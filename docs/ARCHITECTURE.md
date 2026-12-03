# Décisions d’architecture

## Découpage

- Le service Stremio est un projet indépendant sous `yatte-media-addon/`; il peut être publié comme dépôt GitHub autonome.
- Le serveur personnel conserve le backend aria2/SQLite déjà présent à la racine. Il expose un contrat API public en lecture seule dans `backend/yatte-addon-api.js`.
- Le trafic de catalogue/métadonnées va de l’addon à TMDB. Le trafic bibliothèque/progression va de l’addon au serveur Yatte. Le flux vidéo va directement du client Stremio au serveur Yatte.

```text
Stremio ──HTTPS/CORS──> Yatte Media Addon ──HTTPS──> TMDB
   │                             │
   │                             └──API JSON lecture seule──> Yatte Media Server
   └────────────────────────────URL vidéo signée + Range───> Yatte Media Server
```

## Identifiants et ressources

- Les éléments TMDB ont des ID namespacés `tmdb:movie:<id>` et `tmdb:series:<id>`; le handler `meta` résout le contenu dans TMDB.
- Les entrées serveur ont `yatte:library:<sha256>`; les épisodes utilisent `yatte:video:<sha256>`.
- `stream` retourne une URL uniquement pour les identifiants Yatte. Les métadonnées TMDB seules n’ont aucun stream.
- La configuration personnelle est facultative. Si elle est absente ou si le serveur est éteint, le catalogue public reste utilisable et la bibliothèque renvoie une liste vide.

## Déploiement

Le SDK gère le manifeste, le protocole JSON, CORS et la page d’installation. Le fournisseur HTTPS termine TLS devant Node. `PUBLIC_ADDON_MODE=true` est le défaut en production. Le mode réseau privé n’est destiné qu’à l’instance auto-hébergée que l’utilisateur contrôle.

Le SDK incorpore la configuration à l’URL d’installation. Les paramètres ne sont pas inscrits dans les journaux par l’application, mais un proxy/hébergeur peut journaliser les chemins. Le jeton est dédié en lecture seule et l’URL ne contient jamais l’URL signée de stream avec le secret brut.

## Données et disponibilité

- Le cache TMDB est volatile, borné à 250 entrées, cinq minutes; aucune base addon n’est nécessaire.
- Les limites TMDB, coupures réseau, compatibilité codecs et mise en veille du téléphone restent des dépendances externes.
- Les extraits de bibliothèque ne sont créés qu’après statut aria2 `complete`, métadonnées file terminées, contrôle de taille, `realpath` dans la racine et fichier régulier.
- Les noms `SxxEyy` sont groupés par heuristique; les titres hors de cette convention seront traités comme films jusqu’à l’ajout d’une édition manuelle des métadonnées.
