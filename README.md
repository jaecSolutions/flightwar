# Flightwar

Jeu de combat 3D en deathmatch, jouable dans le navigateur, au clavier et à la souris, à la manette ou au doigt. Tous les ennemis sont conduits par l'ordinateur.

**Jouer : https://flightwar.jaec.ca**

- **11 engins à piloter** : A-10, F-22, F-35, SR-71, AH-64, Ka-52, M24 Chaffee, Tiger I, Leclerc, Gepard et 9K22 Tunguska.
- **2 cartes** : une ville en ruines au coucher du soleil et un fjord.
- **2 modes** : chacun pour soi ou deux équipes, contre 26, 34 ou 42 ennemis, plus 6 navires de guerre.
- **Des pièces à gagner** : 20 pour la première place, jusqu'à 1 pour la dernière. Elles servent à acheter le AH-64 (150), le SR-71 (250), le F-35 (375) et le F-22 (500).

## Lancer le jeu sur son ordinateur

Rien à installer ni à compiler, mais il faut un petit serveur : un double-clic sur `index.html` ne suffit pas, parce que les navigateurs bloquent les modules JavaScript ouverts comme simples fichiers.

```sh
git clone https://github.com/jaecSolutions/flightwar.git
cd flightwar
python3 -m http.server 8000
```

Ouvrir ensuite http://localhost:8000. `npx serve` fait aussi l'affaire.

Il faut un navigateur récent avec WebGL 2 et une connexion Internet, car Three.js vient de jsDelivr et les polices de Google Fonts.

## Commandes

| | Clavier et souris | Manette |
|---|---|---|
| **En avion** | | |
| Piloter | Souris | Stick gauche |
| Bouger la caméra | C : derrière toi | Stick droit |
| Plus ou moins de gaz | W S | A B |
| Plein gaz, postcombustion | Maj | A tenu |
| Aérofrein, virage serré | Espace | B tenu |
| Roulis à gauche, à droite | A D | ◄ ► |
| **En hélicoptère** | | |
| Avancer, reculer | W S | Stick gauche |
| Tourner | Souris | Stick gauche |
| Caméra et canon | Souris | Stick droit |
| Glisser de côté | A D | ◄ ► |
| Monter, descendre | Espace, C | A B |
| Foncer | Maj | L3 |
| **En char et en antiaérien** | | |
| Caméra, la tourelle suit | Souris | Stick droit |
| Rouler, tourner | W S A D | Stick gauche |
| Lunette de tir | Maj | LT |
| Frein | Espace | B |
| **Partout** | | |
| Canon | Clic gauche | RT |
| Missile, roquettes, mitrailleuse | Clic droit, F | RB |
| Changer d'arme ou d'obus | R | LB |
| Cible suivante | T | Y |
| Leurres ou fumigènes | X | X |
| Changer de vue | V | R3 |
| Pointage | Tab | View |
| Pause | Échap ou P | Menu |
| Couper le son | M | |

## Mise en ligne

Le site est servi par le Worker Cloudflare `flightwar`, relié à ce repo : un push sur `main` le met à jour tout seul. La configuration est dans `wrangler.jsonc`.

Seuls `index.html` et le dossier `js/` sont publiés. Pour ajouter un dossier au site, des images par exemple, l'ajouter à la commande de copie dans ce fichier.

## Sauvegarde

Les pièces, les achats et les réglages restent dans le navigateur (`localStorage`). Ils ne passent pas d'un appareil à l'autre, et ceux gagnés dans la version de Claude ne suivent pas sur le site.

## Le code

Du JavaScript en modules, sans étape de compilation. Les modèles 3D, les cartes et les sons sont tous générés par le code : il n'y a aucune image ni aucun fichier audio.

| Fichiers dans `js/` | Rôle |
|---|---|
| `jeu.js` | Démarrage, menus, boucle de jeu, boutique, sauvegarde |
| `partie.js`, `pieces.js` | Règles d'une manche, troupes, pointage, monnaie et prix |
| `engins.js`, `physique.js`, `combat.js` | Fiches des engins, déplacements, gravité, armes et dégâts |
| `ia.js` | Conduite des ennemis |
| `commandes.js`, `manette.js`, `doigts.js`, `regard.js` | Clavier et souris, manette, écran tactile, visée et caméra |
| `ath.js`, `hud.js` | Affichage en jeu, radar |
| `appareils.js`, `blindes.js`, `bateaux.js`, `formes.js`, `vues.js` | Modèles 3D et leur placement |
| `monde.js`, `relief.js`, `ville.js` | Ciel, eau, forêts et base, relief des deux cartes, ville en ruines |
| `rendu.js`, `effets.js`, `fx.js`, `terre.js`, `crash.js` | Lumière et rendu, fumée, explosions, obus au sol, cratères et débris |
| `garage.js` | Hangar et boutique en 3D |
| `son.js` | Sons |
| `hasard.js`, `three.js` | Hasard reproductible, version de Three.js |

Quelques réglages faciles à changer :

- les prix et les pièces gagnées : `js/pieces.js` ;
- la vitesse, la solidité et les armes de chaque engin : `js/engins.js` ;
- le nombre d'ennemis de chaque sorte : `TROUPES`, dans `js/partie.js`.
