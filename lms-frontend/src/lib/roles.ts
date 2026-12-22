export type Role = 'admin' | 'guru' | 'siswa';

/** Base path dasbor masing-masing role (role-based routing). */
export const ROLE_DASHBOARD: Record<Role, string> = {
  admin: '/dashboard/admin',
  guru: '/dashboard/guru',
  siswa: '/dashboard/siswa',
};

/** Label tampilan per role. */
export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrator',
  guru: 'Guru',
  siswa: 'Siswa',
};

/** Navigasi sidebar per role (ikon dipetakan di @/components/icons → NAV_ICON). */
export const NAV_ITEMS: Record<Role, { href: string; label: string; icon: string }[]> = {
  admin: [
    { href: '/dashboard/admin', label: 'Ringkasan', icon: 'home' },
    { href: '/dashboard/admin/users', label: 'Pengguna', icon: 'users' },
    { href: '/dashboard/admin/classrooms', label: 'Kelas', icon: 'book' },
    { href: '/dashboard/admin/certificates', label: 'Sertifikat', icon: 'award' },
    { href: '/dashboard/admin/ai-settings', label: 'AI & Sistem', icon: 'bolt' },
  ],
  guru: [
    { href: '/dashboard/guru', label: 'Ringkasan', icon: 'home' },
    { href: '/dashboard/guru/classrooms', label: 'Kelas Saya', icon: 'book' },
    { href: '/dashboard/guru/students', label: 'Daftar Siswa', icon: 'users' },
    { href: '/dashboard/guru/schedules', label: 'Jadwal Sesi', icon: 'calendar' },
    { href: '/dashboard/profile', label: 'Profil Saya', icon: 'users' },
  ],
  siswa: [
    { href: '/dashboard/siswa', label: 'Ringkasan', icon: 'home' },
    { href: '/dashboard/siswa/classrooms', label: 'Kelas Saya', icon: 'book' },
    { href: '/dashboard/siswa/ai-assistant', label: 'AI Assistant', icon: 'sparkle' },
    { href: '/dashboard/siswa/jadwal', label: 'Jadwal Sesi', icon: 'calendar' },
    { href: '/dashboard/siswa/leaderboard', label: 'Leaderboard', icon: 'trophy' },
    { href: '/dashboard/siswa/certificates', label: 'Sertifikat Saya', icon: 'award' },
  ],
};

/** Role pertama yang dimiliki user (prioritas admin > guru > siswa). */
export function primaryRole(roles: string[]): Role {
  const order: Role[] = ['admin', 'guru', 'siswa'];
  return order.find((r) => roles.includes(r)) ?? 'siswa';
}

/** Redirect path tujuan berdasar role (untuk halaman /dashboard). */
export function dashboardFor(roles: string[]): string {
  return ROLE_DASHBOARD[primaryRole(roles)];
}

/** Apakah role boleh mengakses path tertentu? */
export function canAccess(roles: string[], pathname: string): boolean {
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/profile')) {
    return roles.length > 0;
  }
  const role = primaryRole(roles);
  return pathname.startsWith(ROLE_DASHBOARD[role]);
}
