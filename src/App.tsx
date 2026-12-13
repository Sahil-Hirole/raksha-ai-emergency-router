/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { HospitalDashboardPage } from './components/HospitalDashboardPage.tsx';
import { LandingHero } from './components/LandingHero.tsx';
import { PhoneFlow } from './components/PhoneFlow.tsx';
import type { LanguageCode } from './lib/types.ts';

type AppRoute = 'hero' | 'report' | 'hospital';

function getPathRoute(): AppRoute {
  if (typeof window === 'undefined') return 'hero';
  const { pathname, search } = window.location;
  if (pathname.startsWith('/hospital')) return 'hospital';
  if (pathname.startsWith('/report') || new URLSearchParams(search).get('autostart') === '1') {
    return 'report';
  }
  return 'hero';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getPathRoute);
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageCode>('en');

  useEffect(() => {
    const handlePop = () => setRoute(getPathRoute());
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const navigateTo = (path: '/' | '/report' | '/hospital') => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    if (path === '/hospital') {
      setRoute('hospital');
    } else if (path === '/report') {
      setRoute('report');
    } else {
      setRoute('hero');
    }
    window.scrollTo(0, 0);
  };

  if (route === 'hospital') {
    return <HospitalDashboardPage onNavigatePhone={() => navigateTo('/report')} />;
  }

  if (route === 'report') {
    return (
      <PhoneFlow
        initialStep="report"
        initialLanguage={selectedLanguage}
        onLanguageChange={setSelectedLanguage}
        onBackToHero={() => navigateTo('/')}
        onNavigateDashboard={() => navigateTo('/hospital')}
      />
    );
  }

  return (
    <LandingHero
      selectedLanguage={selectedLanguage}
      onSelectLanguage={setSelectedLanguage}
      onStartReport={(lang) => {
        if (lang) setSelectedLanguage(lang);
        navigateTo('/report');
      }}
      onNavigateDashboard={() => navigateTo('/hospital')}
    />
  );
}
