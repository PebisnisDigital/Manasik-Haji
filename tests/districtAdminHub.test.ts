import { describe, expect, it } from 'vitest';
import { districtAdminModules } from '../src/districtAdminHub';

describe('district admin hub', () => {
  const routes = districtAdminModules.flatMap(module => module.actions.map(action => action.href));

  it('covers the five business lobby menus, access, and the bonus game', () => {
    expect(districtAdminModules.map(module => module.title)).toEqual([
      'Member & akses',
      'Loket Autojualan',
      'Affiliate Saya',
      'Komisi Saya',
      'Bank Konten & jadwal',
      'Grup WhatsApp Member',
      'Bonus Manasik Haji 3D',
    ]);
    expect(routes).toContain('#tickets?status=approved');
    expect(routes).toContain('#autojualan?tab=members');
    expect(routes).toContain('#autojualan?tab=content');
    expect(routes).toContain('#autojualan?tab=calendar');
    expect(routes).toContain('#referrals?tab=command');
    expect(routes).toContain('#referrals?tab=payout');
    expect(routes).toContain('#settings?modal=support');
    expect(routes).toContain('#hajji-bonus');
    expect(routes).toContain('#participants');
  });

  it('exposes unique, same-app admin routes without member credentials', () => {
    expect(new Set(routes).size).toBe(routes.length);
    for (const route of routes) {
      expect(route).toMatch(/^(?:#[a-z-]+(?:\?(?:status|tab|modal)=[a-z-]+)?|\.\/bankkonten\?admin=1)$/);
      expect(route).not.toMatch(/token|secret|magic=|board=magic/);
    }
  });
});
