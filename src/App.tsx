/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { HospitalDashboardPage } from './components/HospitalDashboardPage.tsx';
import { PhoneFlow } from './components/PhoneFlow.tsx';

function getPathRoute(): 'phone' | 'hospital' {
  if (typeof window === 'undefined') return 'phone';
  return window.location.pathname.startsWith('/hospital') ? 'hospital' : 'phone';
}

export default function App() {
  const [route, setRoute] = useState<'phone' | 'hospital'>(getPathRoute);

  useEffect(() => {
    const handlePop = () => setRoute(getPathRoute());
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const navigateTo = (path: '/' | '/hospital') => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(path === '/hospital' ? 'hospital' : 'phone');
    window.scrollTo(0, 0);
  };

  if (route === 'hospital') {
    return <HospitalDashboardPage onNavigatePhone={() => navigateTo('/')} />;
  }

  return <PhoneFlow onNavigateDashboard={() => navigateTo('/hospital')} />;
}
