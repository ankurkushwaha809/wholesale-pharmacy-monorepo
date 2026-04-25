export default function sitemap() {
  const baseUrl = 'https://www.kuremedi.com';
  const routes = [
    '',
    '/policy',
    '/privacy-policy',
    '/terms-and-conditions',
    '/faq',
    '/contact',
    '/support',
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === '' ? 'daily' : 'weekly',
    priority: route === '' ? 1 : 0.7,
  }));
}