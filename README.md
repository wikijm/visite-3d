# 🏗️ Visite Virtuelle Architecturale 3D & 360° — Portail Web Privé

Application Web statique de visite virtuelle immobilière et architecturale interactive en temps réel (**Maquette 3D `.GLB` Three.js**, **Scènes Photoréalistes 3D Gaussian Splatting `.SOG` 8K**, **Panoramas `360°` 32 MP** et **Visites Vidéo Guidées HTML5**), déployée sur GitHub Pages avec une architecture de sécurité **Zero-Data Public Frontend**.

🔗 **Application en ligne :** [https://wikijm.github.io/visite-3d/](https://wikijm.github.io/visite-3d/) *(accès privé soumis à authentification à deux facteurs)*

---

## 🔒 Architecture de Sécurité : *Zero-Data Public Frontend* + Cloud Privé Supabase

Ce dépôt GitHub étant public pour permettre l'hébergement statique via **GitHub Pages**, l'application applique une séparation stricte entre le **moteur de rendu client** (public, générique et autonome) et les **données du bien** (privées et chiffrées sur **Supabase**) :

- **Aucune donnée sensible dans le dépôt Git** : aucun modèle binaire 3D (`.glb`, `.sog`, `.spz`), aucune photo `360°`, aucune vidéo `.mp4`, aucune vignette, aucune coordonnée géographique, aucune adresse postale ni secret d'authentification n'est présent dans le code source public (verrouillé par `.gitignore` et audit automatisé anti-fuite).
- **Authentification forte en 2 étapes (`auth-gate` + OTP e-mail)** :
  1. Vérification côté serveur (Supabase Edge Function `auth-gate`) du mot de passe d'invitation partagé et de l'adresse e-mail du visiteur.
  2. Envoi et validation d'un **code OTP à 6 chiffres** à usage unique ouvrant une session JWT Supabase Auth (valide 30 jours, révocable côté serveur).
- **Contrôle d'accès Postgres RLS & URLs signées éphémères** :
  - Le manifeste descriptif de la visite (titres, chapitres vidéo, points de téléportation 3D, préréglages caméra) est stocké uniquement dans la table Postgres `public.tour_manifest` protégée par **Row-Level Security (RLS)**.
  - Tous les fichiers médias et modèles 3D résident dans le bucket privé **Supabase Storage `maison-private`** et sont diffusés en mémoire navigateur (`ReadableStream` / `ArrayBuffer` / `Blob`) via des **URLs signées temporaires** à durée de vie limitée.

```mermaid
sequenceDiagram
    autonumber
    actor V as "Visiteur (PC / Mobile)"
    participant GH as "GitHub Pages (Shell Statique Public)"
    participant EF as "Supabase Edge Function (auth-gate)"
    participant DB as "Postgres RLS (tour_manifest)"
    participant ST as "Supabase Storage Privé (maison-private)"

    V->>GH: Ouvre index.html / modele3d.html
    Note over GH: Zéro média, zéro adresse, zéro secret dans le HTML
    V->>EF: 1) E-mail + Mot de passe d'invitation
    EF-->>V: Envoi d'un code OTP à 6 chiffres par e-mail
    V->>EF: 2) Validation du code OTP -> Session JWT (30 j)
    V->>DB: Lecture de tour_manifest (vérification RLS active)
    DB-->>V: Configuration JSON privée (zones, caméras, chapitres)
    V->>ST: Demande d'URLs signées temporaires (TTL 2 h)
    ST-->>V: Streaming chiffré (.glb, .sog, 360° 32 MP, .mp4)
```

---

## 🧩 Les 4 Modules Interactifs

### 1. `index.html` — Portail d'Accès & Lecteur Vidéo HTML5 Cinéma
- **Portail d'authentification 2FA** (e-mail + mot de passe + code OTP 6 chiffres) et redirection automatique des sous-pages non authentifiées.
- **Tableau de bord dynamique** généré à partir du manifeste privé (accès direct à la maquette architecturale `.GLB`, aux scènes Gaussian Splatting `.SOG` et aux panoramas `360°`).
- **Lecteur vidéo HTML5 sur mesure** :
  - Visites guidées ralenties en haute définition avec **chapitres cliquables par pièce** et repères visuels sur la barre de lecture,
  - Contrôle fin de la vitesse de lecture de **`0.25×` à `2.00×`** (puces rapides + curseur continu mémorisé),
  - Sauts rapides `⏪ -5 s` / `+5 s ⏩`, lecture en boucle, plein écran natif et téléchargement MP4 via lien signé.

### 2. `modele3d.html` — Maquette Architecturale 3D Interactive (`.GLB` · Three.js r169)
Visionneuse CAO / BIM légère et fluide propulsée par **Three.js `r169` 100 % embarqué localement** (`./three_lib/`, aucune dépendance CDN externe fragile), avec suivi du téléchargement en **`Mo` et `%`** :
- **Bascule immédiate Extérieur ↔ Intérieur** avec transition caméra interpolée :
  - **🛸 Extérieur (Vue Drone)** : orbite `360°` amortie autour du bâtiment et du terrain, mode **▶ Vol Drone Auto** (réglage en direct de la vitesse angulaire, du rayon et de l'altitude) et **5 caméras extérieures préréglées** en un clic.
  - **🚶 Intérieur (Hauteur d'œil `1,65 m`)** : caméra verrouillée à hauteur de regard humain (`1,65 m` au-dessus du niveau de plancher courant avec suivi automatique par raycasting vertical sur les marches d'escalier, déverrouillable en mode *Hauteur libre*), mode **🔄 Tour 360° lent sur place**, **🎮 double joystick virtuel tactile** et marche par **double-clic direct sur un plancher**.
- **Calques architecturaux & inspection structurelle** :
  - **`🪑 Meubles : Affichés / Masqués`** : masque ou réaffiche instantanément tout le mobilier amovible (`Furniture_*`) pour inspecter les volumes habitables nus sans altérer les murs, dalles, menuiseries ni équipements sanitaires/cuisine fixes.
  - **`🚪 Portes : Ouvertes / Fermées`** : anime en douceur sur leurs gonds verticaux (`±85°` ↔ `0°` par interpolation quaternion `slerp`) les **9 portes intérieures battantes** (`InteriorDoorPivot_*`), tout en maintenant l'enveloppe extérieure fermée.
  - **Sous-calques détaillés** dans `⚙️ Options` : équipements fixes (`Fixtures_*`), végétation extérieure, terrain/aménagements extérieurs et repères de pièces au sol.
- **Coupes Maquette 3D (*Dollhouse*)** :
  - **`🏠 Complète`** (bâtiment complet avec toitures),
  - **`📐 1er Étage`** (toiture principale déposée pour lecture plongeante du niveau supérieur),
  - **`📐 Coupe RDC`** (dépose du niveau supérieur et des toitures pour lecture complète du rez-de-chaussée, combinable avec ou sans meubles et portes ouvertes/fermées).
- **Téléportation & Outils d'analyse** :
  - Barre de navigation rapide sur **18 zones classées par niveau** (*RDC*, *1er Étage*, *Extérieurs*) + **repères 3D cliquables au sol** avec masquage automatique par occlusion murale (raycasting ligne de vue).
  - **`📏 Mètre 3D`** : outil de prise de cotes point-à-point par raycasting 3D affichant la distance totale ainsi que les composantes horizontale (`H`) et verticale (`V`).
  - **`🧭 Boussole Nord dynamique`** calée sur l'orientation géographique réelle (clic = alignement caméra au Nord).
  - **`☀️ Ensoleillement & Ombres portées`** : simulation de la course solaire de `07h00` à `20h00` avec température de couleur évolutive, ombres douces `PCFSoftShadowMap` et rendu `ACESFilmicToneMapping`.

### 3. `viewer3d.html` — Scènes 3D Photoréalistes Gaussian Splatting (`.SOG` 8K)
- Rendu neuronal 3D temps réel (**3D Gaussian Splatting** compressé au format `.sog`) basé sur un moteur WebGL autonome embarqué.
- Navigation hybride : survol drone orbital extérieur, déplacement fluide d'un point de vue intérieur à l'autre via anneaux lumineux au sol, double joystick virtuel pour smartphone/tablette et contrôle d'altitude verrouillable.

### 4. `pano360.html` — Panoramas 360° Haute Définition par Zone (32 MP)
- Moteur WebGL 1 / WebGL 2 équirectangulaire léger sans bibliothèque lourde pour photos sphériques `360°` (`8000 × 4000 px`).
- Adaptation matérielle automatique à la capacité GPU (`gl.MAX_TEXTURE_SIZE`) et gestion des textures NPOT (`CLAMP_TO_EDGE`) garantissant une compatibilité totale sur smartphones Android / iOS comme sur ordinateurs de bureau.
- Rotation panoramique automatique débrayable au toucher, inversion du sens de rotation, réglage de vitesse (`0–40 °/s`) et zoom fluide (`32°–105°`).

---

## ⌨️ Commandes Clavier Universelles (`AZEQSD` / `QWEASD`), Souris & Tactile

Dans `modele3d.html`, les raccourcis clavier reposent exclusivement sur les codes physiques **`KeyboardEvent.code`** (sans conflit `event.key`) et détectent automatiquement la disposition réelle du clavier via `navigator.keyboard.getLayoutMap()`, la langue du navigateur et la frappe physique (avec bascule manuelle possible dans le dock ou dans `⚙️ Options`) :

| Action | Clavier **AZERTY** (`AZEQSD`) | Clavier **QWERTY / QWERTZ** (`QWEASD`) | Souris (PC) | Écran Tactile (Mobile / Tablette) |
| :--- | :---: | :---: | :--- | :--- |
| **Avancer / Reculer** | `Z` / `S` ou `↑` / `↓` | `W` / `S` ou `↑` / `↓` | Molette (Drone) / Double-clic sol | Joystick virtuel gauche (`🎮 Joysticks`) |
| **Pas latéral Gauche / Droite** | `Q` / `D` ou `←` / `→` | `A` / `D` ou `←` / `→` | Clic droit glissé (pan Drone) | Joystick virtuel gauche (`🎮 Joysticks`) |
| **Tourner caméra Gauche / Droite** | **`A`** / **`E`** (`KeyQ` / `KeyE`) | **`Q`** / **`E`** (`KeyQ` / `KeyE`) | Clic gauche glissé (`360°`) | Glisser 1 doigt ou Joystick virtuel droit |
| **Accélérer le mouvement** | `Maj` (`Shift`) maintenu | `Maj` (`Shift`) maintenu | — | — |
| **Se déplacer vers un point précis** | — | — | Double-clic sur un sol ou clic repère 3D | Toucher un repère lumineux 3D au sol |
| **Zoom / Champ de vision (FOV)** | — | — | Molette souris ou curseur `🔍 FOV` | Pincement à 2 doigts (*pinch-to-zoom*) |
| **Altitude libre (si déverrouillée)** | `PageUp` / `PageDown` | `PageUp` / `PageDown` | Curseur `↕ Altitude caméra libre` | Curseur dans `⚙️ Options` |

> *Note : les raccourcis `A / E` (`Q / E`) et `ZQSD` (`WASD`) fonctionnent aussi bien en **mode Intérieur (`1,65 m`)** (rotation panoramique et marche) qu'en **mode Extérieur (Drone)** (orbite azimutale autour de la cible et vol horizontal).*

---

## 📁 Arborescence du Dépôt

```text
visite-3d/
├── index.html                   # Portail d'authentification 2FA, tableau de bord & lecteur vidéo HTML5 chapitré
├── modele3d.html                # Visionneuse architecturale 3D (.GLB) Three.js : Drone, Intérieur 1,65m, Meubles, Portes, Coupes, Mètre 3D
├── viewer3d.html                # Visionneuse 3D Gaussian Splatting (.SOG 8K) temps réel avec double joystick & repères 3D
├── pano360.html                 # Visionneuse WebGL de panoramas équirectangulaires 360° 32 MP
├── supabase.js                  # Bundle client navigateur @supabase/supabase-js (UMD local épinglé)
├── three_lib/                   # Modules ES Three.js r169 embarqués localement (zéro dépendance CDN)
│   ├── three.module.js
│   ├── GLTFLoader.js
│   ├── OrbitControls.js
│   └── BufferGeometryUtils.js
├── .gitignore                   # Verrouillage strict excluant tout binaire 3D/média (.glb, .sog, .spz, .mp4) et tout jeton/secret
├── .nojekyll                    # Désactivation du traitement Jekyll pour servir tous les modules statiques tels quels
└── README.md                    # Documentation technique et fonctionnelle du projet
```

---

## 📐 Note Méthodologique sur la Modélisation 3D

La maquette architecturale `.GLB` visualisée dans `modele3d.html` est issue d'une reconstruction numérique établie par croisement de **panoramas photographiques `360°`** et de **nuages photogrammétriques 3D Gaussian Splatting**, afin de refléter fidèlement l'état bâti constaté visuellement. En l'absence de relevé contradictoire réalisé au mètre laser par un géomètre-expert, les distances mesurées via l'outil **`📏 Mètre 3D`** sont fournies à titre **purement indicatif** pour l'aide à la visite et à la projection spatiale.
