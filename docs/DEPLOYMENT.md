# Déploiement et publication

## Render

1. Publier le dépôt addon sur GitHub ou le rendre accessible à Render.
2. Créer un Blueprint depuis `render.yaml`.
3. Fournir `TMDB_API_READ_ACCESS_TOKEN` dans la page sécurisée Render.
4. Attendre le déploiement et valider `/manifest.json`, `/configure` et les catalogues.
5. Installer l’URL HTTPS en Stremio. Ajouter un domaine personnalisé si souhaité.

Le domaine public, les secrets Render et la publication communautaire ne sont pas dans le dépôt. La clé TMDB se renseigne côté hébergeur, jamais dans Git.

## Auto-hébergement

```sh
cp .env.example .env
# Modifier .env et fournir un certificat TLS par proxy si l’URL sort du loopback.
npm ci
npm start
```

Pour un serveur public, imposer HTTPS au proxy, limiter l’accès administratif, configurer les secrets et laisser `PUBLIC_ADDON_MODE=true`. Pour un test loopback, `http://127.0.0.1:7000/manifest.json` est accepté par les clients selon la documentation Stremio. Sur un autre appareil, utiliser HTTPS.

## Publication dans les catalogues Stremio

Après qu’un opérateur a validé le déploiement public, soumettre `https://<domaine>/manifest.json` à la collection communautaire Stremio via le SDK ou son formulaire. Cette action est volontairement séparée d’un build local; il faut d’abord posséder un domaine/hébergeur actif, fournir une clé TMDB valide et vérifier le service déployé.

## GitHub Releases

Le workflow CI valide les PR et le workflow de tag `v*` publie une archive source au Release GitHub, si le dépôt GitHub a été créé et que GitHub Actions est activé.
