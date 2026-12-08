export const swaggerSections = [
  { id: 'all', name: 'All APIs' },
  { id: 'storefront', name: 'Storefront' },
  { id: 'account', name: 'Authentication & Account' },
  { id: 'checkout', name: 'Cart & Checkout' },
  { id: 'admin', name: 'Administration' },
  { id: 'system', name: 'System & Documentation' },
];

export function swaggerHtml() {
  return `<!doctype html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Whale API Documentation</title>
  <link rel="icon" type="image/png" sizes="32x32" href="/icon?mode=light" />
  <link rel="stylesheet" href="/swagger-assets/swagger-ui.css" />
  <style>body{margin:0;background:#f6f8fa}.swagger-ui{direction:ltr}.swagger-ui .topbar{background:#152536}.swagger-ui .topbar .link{display:none}.swagger-ui .topbar .download-url-wrapper{width:100%}.swagger-ui .info{margin:24px 0}.swagger-ui .info .description{direction:rtl;text-align:right}.swagger-ui .opblock-tag{font-size:20px}.swagger-ui .filter-container{padding:0 0 16px}.swagger-ui .topbar select{max-width:100%}</style>
</head>
<body>
  <div id="swagger-ui"></div>
  <noscript><div>JavaScript is required to view API documentation.</div></noscript>
  <script src="/swagger-assets/swagger-ui-bundle.js"></script>
  <script src="/swagger-assets/swagger-ui-standalone-preset.js"></script>
  <script>
    function InlineErrorsPlugin(system) {
      return {
        components: {
          errors: function InlineErrors(props) {
            var errors = props.errSelectors.allErrors().toJS().filter(function(error) {
              return error.type === 'thrown' || error.level === 'error';
            });
            if (!errors.length) return null;
            return system.React.createElement('div', {
              className: 'errors-wrapper', role: 'alert', 'aria-live': 'polite'
            }, errors.map(function(entry, index) {
              var error = entry.error || entry;
              var path = error.path || entry.path;
              if (Array.isArray(path)) path = path.join('.');
              var message = error.message || entry.message || 'Unable to load API documentation.';
              return system.React.createElement('div', { className: 'error-wrapper', key: index },
                system.React.createElement('div', { className: 'message', style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, message),
                path ? system.React.createElement('div', { className: 'error-line' }, path) : null
              );
            }));
          }
        }
      };
    }
    window.ui = SwaggerUIBundle({
      urls: ${JSON.stringify(swaggerSections.map(section => ({ name: section.name, url: '/api/openapi?section=' + section.id })))},
      'urls.primaryName': 'All APIs',
      dom_id: '#swagger-ui',
      deepLinking: true,
      filter: true,
      docExpansion: 'none',
      defaultModelsExpandDepth: -1,
      displayRequestDuration: true,
      displayOperationId: true,
      operationsSorter: 'alpha',
      validatorUrl: null,
      persistAuthorization: false,
      requestInterceptor: function(request) { request.credentials = 'same-origin'; return request; },
      responseInterceptor: function(response) {
        if (response.status >= 400 && response.url && response.url.includes('/api/openapi')) {
          try {
            var body = JSON.parse(response.text || response.data);
            var message = body.message || body.error;
            if (typeof message === 'string') response.statusText = message;
          } catch { /* Preserve the HTTP error when the response is not JSON. */ }
        }
        return response;
      },
      presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
      plugins: [InlineErrorsPlugin],
      layout: 'StandaloneLayout'
    });
  </script>
</body>
</html>`;
}
