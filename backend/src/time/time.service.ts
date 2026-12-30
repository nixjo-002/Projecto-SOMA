import { BadRequestException, ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { DatabaseService } from '../database.service';

@Injectable()
export class TimeService implements OnModuleInit {
    // Current offset in milliseconds (cached from DB)
    private offset: number = 0;
    private isSimulated: boolean = false;

    // Sin forwardRef: DatabaseService NO depende de TimeService (no hay ciclo), y el
    // forwardRef rompía el orden de arranque -- Nest llamaba TimeService.onModuleInit
    // (que hace db.query) ANTES de que DatabaseService.onModuleInit creara el pool, y
    // this.pool salía undefined ("Cannot read properties of undefined (reading 'query')").
    // Como dependencia normal, DatabaseService se inicializa primero.
    constructor(private readonly db: DatabaseService) { }

    // Load config from database on startup
    async onModuleInit() {
        await this.loadConfig();
    }

    // Load saved configuration from database
    private async loadConfig() {
        try {
            const result = await this.db.query(
                `SELECT value FROM system_config WHERE key = 'time_simulation'`
            );

            if (result.rows.length > 0) {
                const config = result.rows[0].value;
                this.isSimulated = config.isSimulated || false;
                this.offset = config.offset || 0;

                if (this.isSimulated) {
                    console.log(`🕒 Time System: Loaded SIMULATED TIME from DB (Offset: ${this.offset}ms)`);
                } else {
                    console.log('🕒 Time System: Running in REAL TIME mode');
                }
            } else {
                console.log('🕒 Time System: No saved config, using REAL TIME');
            }
        } catch (error) {
            console.warn('⚠️ Could not load time config from DB:', error.message);
        }
    }

    // Get the current "System Time" (Real or Simulated)
    now(): Date {
        if (!this.isSimulated) {
            return new Date();
        }
        return new Date(Date.now() + this.offset);
    }

    private saving = false;

    async setTime(targetDate: string | null, expectedOffset?: number, expectedSimulated?: boolean) {
        if (this.saving || (expectedOffset !== undefined && expectedOffset !== this.offset) ||
            (expectedSimulated !== undefined && expectedSimulated !== this.isSimulated)) {
            throw new ConflictException('El reloj cambió. Actualiza la hora antes de continuar.');
        }
        if (targetDate !== null && (typeof targetDate !== 'string' || !Number.isFinite(Date.parse(targetDate)))) {
            throw new BadRequestException('Fecha de simulación inválida.');
        }
        const offset = targetDate === null ? 0 : Date.parse(targetDate) - Date.now();
        const isSimulated = targetDate !== null;
        this.saving = true;
        try {
            await this.db.query(
                `INSERT INTO system_config (key, value, updated_at)
                 VALUES ('time_simulation', $1::jsonb, NOW())
                 ON CONFLICT (key)
                 DO UPDATE SET value = $1::jsonb, updated_at = NOW()`,
                [JSON.stringify({ isSimulated, offset })]
            );
            this.isSimulated = isSimulated;
            this.offset = offset;
        } finally {
            this.saving = false;
        }
    }

    // Get Configuration
    getConfig() {
        return {
            isSimulated: this.isSimulated,
            systemTime: this.now().toISOString(),
            realTime: new Date().toISOString(),
            offset: this.offset
        };
    }
}
