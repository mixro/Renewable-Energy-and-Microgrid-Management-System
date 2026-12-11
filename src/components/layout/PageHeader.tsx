import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ALL_NAV, NAV } from './nav';

/** Consistent page title block: section eyebrow, title, description, actions. */
export function PageHeader({ actions, children, description }: { actions?: ReactNode; children?: ReactNode; description?: ReactNode }) {
  const { pathname } = useLocation();
  const item = ALL_NAV.find((n) => n.to === pathname) ?? ALL_NAV[0];
  const section = NAV.find((s) => s.items.includes(item))?.section ?? '';
  const Icon = item.icon;
  return (
    <header className="page-header">
      <div className="page-header-main">
        <div className="page-header-icon">
          <Icon size={22} />
        </div>
        <div>
          <div className="eyebrow">{section}</div>
          <h2>{item.label}</h2>
          <p>{description ?? item.description}</p>
        </div>
      </div>
      {(actions || children) && <div className="page-header-actions">{actions ?? children}</div>}
    </header>
  );
}
