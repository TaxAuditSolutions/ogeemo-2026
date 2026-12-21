import { OGEEMO_ICONS } from '@/components/icons/ogeemo-icons';
import type { MenuItem } from '@/lib/menu-items';

export const hrMenuItems: MenuItem[] = [
    { href: "/workers", icon: OGEEMO_ICONS['employees'], label: "Employees" },
    { href: "/hr-manager/time-off", icon: OGEEMO_ICONS['time-off-leave'], label: "Time Off / Leave" },
    { href: "/field-app", icon: OGEEMO_ICONS['field-app'], label: "Field App" },
];

export default hrMenuItems;
