"use client";

import { phoneOrDesktop } from '@/components/user/PhoneOrDesktop';

// Cada vista se descarga aparte: el celular no baja la de la PC ni al revés.
const View = phoneOrDesktop(() => import('@/components/user/phone/MembersPage'), () => import('@/components/user/classic/MembersPage'));

/** En el celular, como la app; en la PC, el diseño de escritorio de siempre. */
export default function UserGroupMembersPage() {
    return <View />;
}
