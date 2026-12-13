import { useEffect } from 'react';

const SITE = 'Langar Visit Management';

// Browser tab title + meta description for every page
export const PAGES = {
  login: ['Login', 'Sign in to Langar Visit Management with your Badge ID or email to record langar seva for sangat visits.'],
  adminHome: ['Admin', 'Admin console: create centers and Incharge logins, manage departments and see all centers at a glance.'],
  home: ['Home', 'Home screen for your center: quick access to atta, parsada, kadhav, boiler, dispatch and department entries.'],
  '/atta': ['Atta Room & Ghan', 'Record atta received in the Atta Room and the atta used and ghan made, with live stock of atta in the room.'],
  '/parsada': ['Parsada Packing', 'Pack parsada into boxes and trolleys and mark them ready to send to plots.'],
  '/kadhav': ['Kadhav', 'Record dal and sabji cooked in each kadhav and fill rehri and containers ready for dispatch.'],
  '/boiler': ['Boiler', 'Record rice cooked in boilers and fill rice trolleys ready for dispatch.'],
  '/dispatch': ['Dispatch & Transfer', 'Send ready containers to plots, move them between plots and record things returned back, for each meal and date.'],
  '/dept': ['Department Transfer', 'Record langar food given to other departments with the number of sangat served.'],
  '/records': ['Records', 'Listings of all entries and containers for the current programme, grouped by day and module.'],
  '/dashboard': ['Dashboard', 'Live dashboard of atta, parsada, kadhav, boiler, dispatch and department figures for the current programme.'],
  '/reports': ['Reports', 'Reports for the programme: totals, dispatches by meal, by day, by plot and by department, with CSV export and print.'],
  '/setup': ['Setup', 'Set up programmes, kadhavs, plots, boilers, boxes and trolleys and sewadar logins, with Excel import.'],
  '/profile': ['My Profile', 'Your profile details and access in Langar Visit Management.'],
  '/settings': ['Settings', 'Choose your app theme colours and other personal settings.'],
  '/password': ['Change Password', 'Change your Langar Visit Management password.'],
  notFound: ['Page Not Found', 'The page you are looking for does not exist. Go back to the Langar Visit Management home page.'],
};

export function pageKey(pathname, user) {
  const p = pathname.replace(/\/+$/, '') || '/';
  const base = p.startsWith('/reports/') ? '/reports' : p;
  if (!user) return base === '/' || base === '/login' || PAGES[base] ? 'login' : 'notFound';
  if (base === '/') return user.role === 'admin' ? 'adminHome' : 'home';
  if (user.role === 'admin' && !['/profile', '/settings', '/password'].includes(base)) return 'notFound';
  if (base === '/setup' && user.role !== 'incharge') return 'home';
  return PAGES[base] && base.startsWith('/') ? base : 'notFound';
}

function setMeta(name, content, attr = 'name') {
  let el = document.head.querySelector(`meta[${attr}="${name}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, name); document.head.appendChild(el); }
  el.setAttribute('content', content);
}

export function useRouteMeta(pathname, user, ready = true) {
  const key = pageKey(pathname, user);
  useEffect(() => {
    if (!ready) return; // wait until we know who is logged in, so the title does not flash "Login"
    const [name, desc] = PAGES[key];
    const title = `${name} · ${SITE}`;
    document.title = title;
    setMeta('robots', key === 'login' ? 'index, follow' : 'noindex, nofollow'); // only the public login page may be indexed
    setMeta('description', desc);
    setMeta('og:title', title, 'property');
    setMeta('og:description', desc, 'property');
    setMeta('twitter:title', title);
    setMeta('twitter:description', desc);
  }, [key, ready]);
}
