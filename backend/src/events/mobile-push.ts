import {
  Body,
  Controller,
  ForbiddenException,
  Injectable,
  Logger,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { IsBoolean, Matches, ValidateIf } from 'class-validator';
import { GoogleAuth } from 'google-auth-library';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { DatabaseService } from '../database.service';

export class PushOptions {
  @IsBoolean() payments: boolean;
  @IsBoolean() loans: boolean;
  @ValidateIf((o: PushOptions) => o.payments || o.loans)
  @Matches(/^[\w:-]{32,4096}$/)
  token?: string;
}

type Notice = {
  id: string;
  category: 'payments' | 'loans';
  state?: string;
  club: string;
  registration: string;
  token: string;
};

export function envelope(row: Notice) {
  return {
    message: {
      token: row.token,
      // Expo Android renders data messages with the bundled SOMA artwork.
      // A notification payload would bypass the app while it is in the background.
      data: {
        title:
          row.category === 'payments'
            ? 'Pago registrado'
            : row.state === 'approved'
              ? 'Préstamo aprobado'
              : 'Solicitud de préstamo rechazada',
        message:
          row.category === 'payments'
            ? 'Consulta el desglose en SOMA.'
            : row.state === 'approved'
              ? 'Revisa tus cuotas y fechas de pago.'
              : 'Abre SOMA para revisar la respuesta.',
        channelId: row.category,
        tag: 'soma-' + row.id,
        category: row.category,
        club: row.club,
        registration: row.registration,
      },
      android: {
        ttl: '3600s',
        priority: 'HIGH',
      },
    },
  };
}

@Injectable()
export class MobilePush {
  private readonly logger = new Logger(MobilePush.name);
  private readonly project = process.env.SOMA_FCM_PROJECT;
  private readonly auth =
    this.project && process.env.GOOGLE_APPLICATION_CREDENTIALS
      ? new GoogleAuth({
          scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
        })
      : null;
  private busy = false;
  constructor(private db: DatabaseService) {}

  async configure(user: AuthUser, options: PushOptions) {
    if (!user.sid) throw new ForbiddenException();
    if (!options.loans && !options.payments) {
      await this.db.query(
        'DELETE FROM mobile_push_devices WHERE subject=$1 AND sid=$2',
        [user.sub, user.sid],
      );
      return { registration: null };
    }
    if (!this.auth)
      throw new ServiceUnavailableException('Avisos remotos sin configurar.');
    const result = await this.db.query(
      `
      INSERT INTO mobile_push_devices AS d(subject,sid,token,payments,loans)
      SELECT $1::uuid,$2,$3,$4,$5 FROM auth_active_sessions
      WHERE subject=$1::uuid::text AND session_id=$2 AND expires_at>now()
      ON CONFLICT(subject) DO UPDATE SET sid=excluded.sid,token=excluded.token,
        payments=excluded.payments,loans=excluded.loans,
        registration=CASE WHEN (d.sid,d.token,d.payments,d.loans) IS DISTINCT FROM
        (excluded.sid,excluded.token,excluded.payments,excluded.loans)
        THEN gen_random_uuid() ELSE d.registration END RETURNING registration`,
      [user.sub, user.sid, options.token, options.payments, options.loans],
    );
    if (!result.rowCount) throw new ForbiddenException();
    return result.rows[0] as { registration: string };
  }

  @Interval(15000)
  async deliver() {
    if (!this.auth || this.busy) return;
    this.busy = true;
    try {
      await this.db
        .query(`DELETE FROM mobile_push_queue WHERE created_at<now()-interval '24 hours'
        OR (attempts>=6 AND retry_at<now())`);
      const result = await this.db.query(`
        WITH claim AS (
          SELECT q.id,d.token FROM mobile_push_queue q
          JOIN mobile_push_devices d ON d.subject=q.subject AND d.registration=q.registration
          JOIN auth_active_sessions s ON s.subject=d.subject::text AND s.session_id=d.sid AND s.expires_at>now()
          JOIN group_members m ON m.group_id=q.club AND m.user_id=d.subject
          WHERE q.retry_at<=now() AND q.attempts<6 AND (
            (q.category='payments' AND d.payments AND EXISTS (
              SELECT 1 FROM voucher_allocations a JOIN charges c ON c.id=a.charge_id
              WHERE a.voucher_id=q.source_id AND c.user_id=d.subject AND c.group_id=q.club AND a.amount>0
            )) OR (q.category='loans' AND d.loans AND EXISTS (
              SELECT 1 FROM loan_requests l WHERE l.id=q.source_id AND l.status=q.state AND l.user_id=d.subject AND l.group_id=q.club
            )))
          ORDER BY q.retry_at LIMIT 10 FOR UPDATE OF q SKIP LOCKED
        )
        UPDATE mobile_push_queue q SET attempts=attempts+1,
          retry_at=now()+interval '1 minute'*power(2,attempts)
        FROM claim WHERE q.id=claim.id RETURNING q.id,q.registration,q.club,q.category,q.state,claim.token`);
      if (!result.rowCount) return;
      const token = await this.auth.getAccessToken();
      if (!token) return;
      await Promise.all(
        (result.rows as Notice[]).map((row) => this.send(row, token)),
      );
    } catch {
      this.logger.warn('No se pudo procesar la cola de avisos móviles.');
    } finally {
      this.busy = false;
    }
  }

  private async send(row: Notice, token: string) {
    const res = await fetch(
      'https://fcm.googleapis.com/v1/projects/' +
        encodeURIComponent(this.project!) +
        '/messages:send',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(envelope(row)),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (res.ok)
      await this.db.query('DELETE FROM mobile_push_queue WHERE id=$1', [
        row.id,
      ]);
    else if (res.status === 404) {
      const body = (await res.json()) as {
        error?: { details?: { errorCode?: string }[] };
      };
      if (body.error?.details?.some((d) => d.errorCode === 'UNREGISTERED'))
        await this.db.query(
          'DELETE FROM mobile_push_devices WHERE registration=$1 AND token=$2',
          [row.registration, row.token],
        );
    }
  }
}

@Controller('events')
@Roles('user')
export class PushController {
  constructor(private push: MobilePush) {}
  @Post('device')
  configure(@CurrentUser() user: AuthUser, @Body() options: PushOptions) {
    return this.push.configure(user, options);
  }
}
