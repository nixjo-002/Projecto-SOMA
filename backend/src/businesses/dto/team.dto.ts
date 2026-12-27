import { IsIn, IsUUID } from 'class-validator';

export const staffRoles = ['manager', 'seller', 'operator'] as const;
export type BusinessRole = 'owner' | (typeof staffRoles)[number];

export class TeamChangeDto {
  @IsUUID() userId: string;
  @IsUUID() revision: string;
  @IsIn([...staffRoles, 'revoke']) action:
    Exclude<BusinessRole, 'owner'> | 'revoke';
}
