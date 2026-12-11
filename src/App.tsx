import { Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import Overview from '@/pages/Overview';
import Placeholder from '@/pages/Placeholder';
import NotFound from '@/pages/NotFound';
import { ALL_NAV } from '@/components/layout/nav';

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Overview />} />
        {ALL_NAV.filter((n) => n.to !== '/').map((n) => (
          <Route key={n.to} path={n.to.slice(1)} element={<Placeholder title={n.label} />} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
