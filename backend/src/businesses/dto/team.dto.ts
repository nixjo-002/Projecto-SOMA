import { IsEmail, IsIn, IsUUID, MaxLength } from 'class-validator';

export const staffRoles = ['manager', 'seller', 'operator'] as const;
export type BusinessRole = 'owner' | (typeof staffRoles)[number];

export class TeamChangeDto {
  @IsUUID() userId: string;
  @IsUUID() revision: string;
  @IsIn([...staffRoles, 'revoke']) action:
    Exclude<BusinessRole, 'owner'> | 'revoke';
}

export class TeamInviteDto {
  @IsEmail() @MaxLength(254) email: string;
  @IsIn(staffRoles) role: Exclude<BusinessRole, 'owner'>;
}
export class InvitationIdDto {
  @IsUUID() id: string;
}
export class InvitationReplyDto extends InvitationIdDto {
  @IsIn(['accept', 'decline']) action: 'accept' | 'decline';
}
