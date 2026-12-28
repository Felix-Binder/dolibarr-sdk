import type { Manifest, ManifestParam, ManifestRoute } from './manifest.ts';

export interface MethodModel {
  route: ManifestRoute;
  name: string;
  /** In the order of the placeholders. */
  pathParams: ManifestParam[];
  bodyParams: ManifestParam[];
  queryParams: ManifestParam[];
  /** The whole body is one free-form object instead of named parameters. */
  rawBody: boolean;
  /** Supports `pagination_data`. */
  paged: boolean;
}

export interface ResourceModel {
  key: string;
  resource: string;
  methods: MethodModel[];
}

const METHOD_NAMES: Record<string, string> = {
  settodraft: 'setToDraft',
  settopaid: 'setToPaid',
  settounpaid: 'setToUnpaid',
  setinvoiced: 'setInvoiced',
};

const OVERRIDES: Record<string, string> = {
  'Login.index': 'login',
  'Status.index': 'get',
  'Documents.index': 'download',
  'Documents.getDocumentsListByElement': 'list',
  'Documents.post': 'upload',
  'Documents.builddoc': 'build',
  'EmailTemplates.putbyLabel': 'updateByLabel',
  'EmailTemplates.deleteByLAbel': 'deleteByLabel',
  'Setup.getListOfsocialNetworks': 'getListOfSocialNetworks',
  'Thirdparties.splitdiscount': 'splitDiscount',
  'Thirdparties.postSocieteAccount': 'createSocieteAccountForSite',
  'Thirdparties.putSocieteAccount': 'updateSocieteAccountForSite',
  'Thirdparties.deleteSocieteAccount': 'deleteSocieteAccountForSite',
  'Webhook.listOfTriggers': 'listTriggers',
};

const PREFIXES: Record<string, string> = { index: 'list', post: 'create', put: 'update', del: 'delete' };

export function resourceKey(resource: string): string {
  return resource === 'Login' ? 'auth' : resource.charAt(0).toLowerCase() + resource.slice(1);
}

const routeId = (route: ManifestRoute): string => `${route.resource}.${route.method}`;

export function methodName(route: ManifestRoute): string {
  return (
    OVERRIDES[routeId(route)] ??
    METHOD_NAMES[route.method] ??
    route.method.replace(/^(index|post|put|del)(?=[A-Z]|$)/, (prefix) => PREFIXES[prefix]!)
  );
}

function toMethod(route: ManifestRoute): MethodModel {
  const params = (place: ManifestParam['in']) => route.params.filter((p) => p.in === place);
  const position = (param: ManifestParam) => route.path.indexOf(`{${param.name}}`);
  const query = params('query');
  const queryParams = query.filter((p) => p.name !== 'pagination_data');
  const bodyParams = params('body');
  return {
    route,
    name: methodName(route),
    pathParams: params('path').sort((a, b) => position(a) - position(b)),
    bodyParams,
    queryParams,
    rawBody: bodyParams.some((p) => p.name === 'request_data'),
    paged: queryParams.length < query.length,
  };
}

export function buildModel(manifest: Manifest): ResourceModel[] {
  const ids = new Set(manifest.routes.map(routeId));
  const stale = Object.keys(OVERRIDES).filter((id) => !ids.has(id));
  if (stale.length > 0) throw new Error(`Overrides without an endpoint: ${stale.join(', ')}`);

  return Object.entries(Object.groupBy(manifest.routes, (r) => r.resource))
    .map(([resource, routes = []]) => ({ key: resourceKey(resource), resource, methods: routes.map(toMethod) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1));
}
