import { privacy, terms, deletion, supportEmail, effectiveDate } from '../../../../shared/policies.ts';
import type { Express } from 'express';
const escape = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export function accountPages(app: Express, portal?: string) {
  const pages = {
    '/privacy': privacy,
    '/terms': terms,
    '/account-deletion': deletion,
    '/delete-account': deletion,
  };
  for (const [path, page] of Object.entries(pages)) {
    app.get(path, (_req, res) => {
      res.set('Cache-Control', 'no-store');
      if (page === deletion && portal) {
        try {
          const url = new URL(portal);
          if (url.protocol === 'https:' && url.pathname !== '/account-deletion')
            return res.redirect(302, url.href);
        } catch {
          /* email fallback */
        }
      }
      const subject = encodeURIComponent(
        page === deletion ? 'Delete my PitchMate account' : 'PitchMate support',
      );
      res.type('html')
        .send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(page.title)} | PitchMate</title>
   <style>body{max-width:44rem;margin:auto;padding:2rem 1.25rem;font:1rem/1.65 system-ui;color:#241934;background:#faf6ff}header{background:#31194e;color:white;padding:1.5rem;border-radius:1.5rem}h1{line-height:1.2}h2{font-size:1.18rem;margin:2rem 0 .3rem}p{margin:.3rem 0;overflow-wrap:anywhere}a{color:#602cb0}nav{display:flex;gap:1rem;flex-wrap:wrap;margin-top:2rem}a.cta{display:inline-block;margin-top:1.5rem;background:#602cb0;color:white;padding:.7rem 1.2rem;border-radius:2rem}</style></head>
   <body><header>PitchMate · ${effectiveDate}<h1>${escape(page.title)}</h1><p>${escape(page.intro)}</p></header><main>
   ${page.sections.map(([h, b]) => `<h2>${escape(h)}</h2><p>${escape(b)}</p>`).join('')}
   <a class="cta" href="mailto:${supportEmail}?subject=${subject}">${page === deletion ? 'Request deletion by email' : 'Email support'}</a></main>
   <nav><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/account-deletion">Delete account</a></nav></body></html>`);
    });
  }
}
