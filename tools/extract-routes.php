<?php
// Runs inside a Dolibarr container: docker exec -i <container> php < tools/extract-routes.php
// Read-only. Loads the API classes, lets Restler compute the routes in memory, prints JSON.
define('NOLOGIN', 1);
define('NOSESSION', 1);
chdir('/var/www/html');
$_SERVER['PHP_SELF'] = '/api/index.php';
ob_start();
require 'master.inc.php';
require_once DOL_DOCUMENT_ROOT.'/includes/restler/framework/Luracast/Restler/AutoLoader.php';
spl_autoload_register(Luracast\Restler\AutoLoader::instance());
require_once DOL_DOCUMENT_ROOT.'/api/class/api.class.php';
require_once DOL_DOCUMENT_ROOT.'/api/class/api_access.class.php';

const ENTITIES = [
	'Societe', 'Contact', 'Product', 'Productlot', 'Entrepot', 'MouvementStock', 'Propal', 'Commande',
	'Facture', 'FactureRec', 'Paiement', 'Contrat', 'Fichinter', 'Expedition', 'Reception', 'Project', 'Task',
	'Ticket', 'User', 'UserGroup', 'ActionComm', 'Categorie', 'Account', 'AccountLine', 'Adherent',
	'AdherentType', 'Subscription', 'Don', 'ExpenseReport', 'Holiday', 'Salary', 'KnowledgeRecord',
	'Mailing', 'MailingTarget', 'Mo', 'BOM', 'MultiCurrency', 'Partnership', 'RecruitmentCandidature',
	'RecruitmentJobPosition', 'CommandeFournisseur', 'FactureFournisseur', 'SupplierProposal', 'Target',
	'Workstation', 'ConferenceOrBoothAttendee', 'CEmailTemplate', 'ObjectLink', 'Hook',
	// Document lines
	'CommonInvoiceLine', 'FactureLigne', 'FactureLigneRec', 'OrderLine', 'PropaleLigne', 'ContratLigne',
	'FichinterLigne', 'ExpenseReportLine', 'BOMLine', 'MoLine', 'ExpeditionLigne', 'SupplierInvoiceLine',
	'CommandeFournisseurLigne', 'SupplierProposalLine',
];

// Returns only the type of a docblock tag, never its prose.
function tagType(string $doc, string $tag): ?string {
	if (!preg_match('/@'.$tag.'\s+(.+)$/m', $doc, $m)) {
		return null;
	}
	$depth = 0;
	$type = '';
	foreach (str_split(trim($m[1])) as $c) {
		$depth += (strpos('<{(', $c) !== false) <=> (strpos('>})', $c) !== false);
		if ($depth === 0 && ctype_space($c)) {
			break;
		}
		$type .= $c;
	}
	return $type;
}

$files = new RegexIterator(
	new RecursiveIteratorIterator(new RecursiveDirectoryIterator(DOL_DOCUMENT_ROOT)),
	'#/class/api_(?!access|mymodule)\w+\.class\.php$#'
);
foreach ($files as $file) {
	if (strpos($file->getPathname(), '/custom/') !== false) {
		continue;
	}
	require_once $file->getPathname();
	$base = str_replace('_', '', ucwords(preg_replace('/^api_|\.class\.php$/', '', $file->getFilename())));
	$class = class_exists($base.'Api') ? $base.'Api' : $base;
	$name = (new ReflectionClass($class))->getName();
	Luracast\Restler\Routes::addAPIClass($name, strtolower($name));
}

require_once DOL_DOCUMENT_ROOT.'/webhook/class/target.class.php';

$routes = [];
foreach (Luracast\Restler\Routes::toArray() as $paths) {
	foreach ($paths as $verbs) {
		foreach ($verbs as $verb => $r) {
			if (!is_array($r) || !isset($r['className'])) {
				continue;
			}
			$key = $verb.' '.$r['className'].'::'.$r['methodName'];
			if (isset($routes[$key])) {
				continue; // Restler registers every index() twice
			}
			$prefix = strtolower($r['className']);
			$rest = ltrim(substr($r['url'], strlen($prefix)), '/');
			$doc = (string) (new ReflectionMethod($r['className'], $r['methodName']))->getDocComment();
			$params = [];
			foreach ($r['metadata']['param'] ?? [] as $p) {
				$params[] = [
					'name' => $p['name'],
					'in' => $p['properties']['from'],
					'type' => implode('|', (array) ($p['type'] ?? 'mixed')),
					'required' => (bool) ($p['required'] ?? false),
				];
			}
			$routes[$key] = [
				'resource' => $r['className'],
				'method' => $r['methodName'],
				'verb' => $verb,
				'path' => '/'.$prefix.($rest === '' ? '' : '/'.$rest),
				'public' => $r['accessLevel'] < 2,
				'params' => $params,
				'returns' => tagType($doc, 'phpstan-return') ?? implode('|', (array) ($r['metadata']['return']['type'] ?? 'mixed')),
			];
		}
	}
}
ksort($routes);

$entities = [];
$missing = [];
foreach (ENTITIES as $class) {
	if (!class_exists($class)) {
		$missing[] = $class;
		continue;
	}
	$fields = [];
	foreach ((new ReflectionClass($class))->getProperties(ReflectionProperty::IS_PUBLIC) as $p) {
		if (!$p->isStatic()) {
			$fields[$p->getName()] = tagType((string) $p->getDocComment(), 'var') ?? 'mixed';
		}
	}
	ksort($fields);
	$entities[$class] = $fields;
}
ob_end_clean();
echo json_encode(
	['dolibarrVersion' => DOL_VERSION, 'routes' => array_values($routes), 'entities' => $entities, 'missingEntities' => $missing],
	JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR
), "\n";
