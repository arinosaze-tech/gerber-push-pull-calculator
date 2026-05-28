# Poutre Gerber — Calculateur Travée Suspendue & Console Push-Pull

Application Flask de prédimensionnement d'une **poutre Gerber en béton précontraint** avec console Push-Pull. Conçue pour les grandes portées (15–45 m) typiques des piscines couvertes, salles omnisports, halls industriels et tribunes de stades.

## Fonctionnalités

- Calcul automatique de la charge linéaire `qEd = 1,35 G + 1,5 Q` depuis une charge surfacique
- Poids propre de la poutre et du plancher (CLT ou dalle béton) inclus automatiquement
- Équilibre Push-Pull de la console : réactions Push et Pull calculées
- Diagramme de moment fléchissant (DMF) avec courbes paraboliques à l'échelle
- Prédimensionnement indicatif de la poutre précontrainte (EC2 simplifié) : section, force de précontrainte P₀, torons T15.7
- Export JSON et impression PDF

## Structure du projet

```
gerber-push-pull-calculator/
├── app.py                   # Application Flask (routes, calculs)
├── prestressed_beam/
│   └── predim.py            # Prédimensionnement poutre précontrainte (EC2)
├── templates/
│   └── index.html           # Interface principale (Jinja2)
├── static/
│   ├── css/style.css        # Styles
│   ├── js/app.js            # Diagramme SVG + logique client
│   └── img/                 # Images conceptuelles
├── requirements.txt
├── Procfile                 # Déploiement Render / Heroku
└── render.yaml
```

## Lancer en local

```powershell
pip install -r requirements.txt
python app.py
```

Puis ouvrir `http://localhost:5000`.

## Déploiement Render

Le projet est prêt à déployer sur [Render.com](https://render.com) :

1. Créer un **Web Service** depuis ce dépôt GitHub
2. Build command : `pip install -r requirements.txt`
3. Start command : `gunicorn app:app`

Les fichiers `Procfile` et `render.yaml` sont déjà configurés.

## Normes et hypothèses

| Paramètre | Valeur |
|---|---|
| Combinaison ULS | EN 1990 : 1,35 G + 1,5 Q |
| Norme béton | EN 1992-1-1 (EC2) |
| Béton | C30/37 à C50/60 (choix utilisateur) |
| Torons précontrainte | T15.7 — fp0,1k = 1600 MPa, A = 140 mm² |
| Pertes globales | 20 % (η = 0,80) |
| Plancher CLT | Règle indicative L/20 |
| Plancher béton | Règle indicative L/30, min 120 mm |
