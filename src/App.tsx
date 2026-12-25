import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import Overview from '@/pages/Overview';
import NotFound from '@/pages/NotFound';

const Network = lazy(() => import('@/pages/Network'));
const Learn = lazy(() => import('@/pages/Learn'));
const Solar = lazy(() => import('@/pages/Solar'));
const Wind = lazy(() => import('@/pages/Wind'));
const Storage = lazy(() => import('@/pages/Storage'));
const Diesel = lazy(() => import('@/pages/Diesel'));
const Grid = lazy(() => import('@/pages/Grid'));
const Loads = lazy(() => import('@/pages/Loads'));
const Events = lazy(() => import('@/pages/Events'));
const Scenarios = lazy(() => import('@/pages/Scenarios'));
const Forecast = lazy(() => import('@/pages/Forecast'));
const Site = lazy(() => import('@/pages/Site'));
const Analytics = lazy(() => import('@/pages/Analytics'));
const Config = lazy(() => import('@/pages/Config'));

export default function App() {
  return (
    <>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Overview />} />
          <Route path="network" element={<Network />} />
          <Route path="learn" element={<Learn />} />
          <Route path="site" element={<Site />} />
          <Route path="solar" element={<Solar />} />
          <Route path="wind" element={<Wind />} />
          <Route path="storage" element={<Storage />} />
          <Route path="diesel" element={<Diesel />} />
          <Route path="grid" element={<Grid />} />
          <Route path="loads" element={<Loads />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="config" element={<Config />} />
          <Route path="events" element={<Events />} />
          <Route path="scenarios" element={<Scenarios />} />
          <Route path="forecast" element={<Forecast />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  );
}
