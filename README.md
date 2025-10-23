# 🏥 MedFlow Backend API

Backend Node.js avec MongoDB pour l'application MedFlow - Système de gestion médicale moderne.

## 📋 Table des matières

- [Fonctionnalités](#fonctionnalités)
- [Technologies](#technologies)
- [Installation](#installation)
- [Configuration](#configuration)
- [Démarrage](#démarrage)
- [Documentation API](#documentation-api)
- [Structure du projet](#structure-du-projet)
- [Tests](#tests)
- [Déploiement](#déploiement)

## ✨ Fonctionnalités

### 🔐 Authentification et autorisation
- Inscription/Connexion JWT
- Gestion des rôles (Patient, Médecin, Réceptionniste, Admin)
- Protection des routes par rôle
- Gestion des sessions

### 👥 Gestion des utilisateurs
- CRUD complet des utilisateurs
- Profils spécialisés par rôle
- Validation des données
- Désactivation de comptes

### 📅 Gestion des rendez-vous
- Création et modification de RDV
- Vérification de disponibilité
- Gestion des statuts
- Historique des modifications

### 💊 Prescriptions médicales
- Création d'ordonnances
- Gestion des médicaments
- Suivi des renouvellements
- Signature électronique

### 🩺 Consultations
- Dossiers de consultation
- Signes vitaux
- Diagnostics et traitements
- Examens complémentaires

## 🛠️ Technologies

- **Runtime:** Node.js 18+
- **Framework:** Express.js
- **Base de données:** MongoDB avec Mongoose
- **Authentification:** JWT (JSON Web Tokens)
- **Validation:** Joi
- **Sécurité:** Helmet, Rate Limiting, CORS
- **Documentation:** Swagger/OpenAPI (à venir)
- **Tests:** Jest + Supertest

## 🚀 Installation

### 1. Prérequis

```bash
# Vérifier Node.js (version 18+ requise)
node --version

# Vérifier npm
npm --version
```

### 2. Cloner et installer

```bash
# Aller dans le dossier backend
cd medflow-backend

# Installer les dépendances
npm install
```

### 3. Configuration MongoDB

📖 **Suivez le guide détaillé :** [MONGODB_SETUP.md](./MONGODB_SETUP.md)

## ⚙️ Configuration

### 1. Variables d'environnement

```bash
# Copier le fichier d'exemple
cp .env.example .env

# Éditer le fichier .env avec vos paramètres
```

### 2. Configuration minimale (.env)

```env
# Port du serveur
PORT=3002

# Base de données MongoDB
MONGODB_URI=mongodb://localhost:27017/medflow

# Clé secrète JWT (CHANGEZ-LA!)
JWT_SECRET=votre_cle_secrete_jwt_tres_longue_et_complexe

# Expiration JWT
JWT_EXPIRE=7d

# Environnement
NODE_ENV=development
```

## 🏃‍♂️ Démarrage

### Développement

```bash
# Démarrer en mode développement (avec rechargement automatique)
npm run dev
```

### Production

```bash
# Démarrer en mode production
npm start
```

### Vérification

Le serveur devrait démarrer et afficher :

```
🚀 Serveur MedFlow Backend démarré sur le port 3002
📱 Environnement: development
MongoDB connecté: localhost:27017
🔗 Health check: http://localhost:3002/health
```

## 📚 Documentation API

### Health Check

```http
GET /health
```

Réponse :
```json
{
  "status": "OK",
  "message": "MedFlow Backend API is running",
  "timestamp": "2024-10-22T10:30:00.000Z",
  "environment": "development"
}
```

### Authentification

#### Inscription
```http
POST /api/auth/register
Content-Type: application/json

{
  "name": "Dr. Marie Dupont",
  "email": "marie.dupont@clinique.com",
  "password": "motdepasse123",
  "role": "doctor",
  "phone": "+33123456789",
  "specialization": "Cardiologie",
  "licenseNumber": "123456789"
}
```

#### Connexion
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "marie.dupont@clinique.com",
  "password": "motdepasse123"
}
```

#### Profil utilisateur
```http
GET /api/auth/me
Authorization: Bearer YOUR_JWT_TOKEN
```

### Routes principales

| Méthode | Route | Description | Rôle requis |
|---------|-------|-------------|-------------|
| `POST` | `/api/auth/register` | Inscription | Public |
| `POST` | `/api/auth/login` | Connexion | Public |
| `GET` | `/api/auth/me` | Profil actuel | Authentifié |
| `GET` | `/api/users` | Liste utilisateurs | Staff |
| `POST` | `/api/users` | Créer utilisateur | Admin |
| `GET` | `/api/appointments` | Liste RDV | Authentifié |
| `POST` | `/api/appointments` | Créer RDV | Authentifié |
| `GET` | `/api/prescriptions` | Liste ordonnances | Authentifié |
| `POST` | `/api/prescriptions` | Créer ordonnance | Médecin |

## 📁 Structure du projet

```
medflow-backend/
├── src/
│   ├── models/          # Modèles MongoDB
│   │   ├── User.js
│   │   ├── Appointment.js
│   │   ├── Prescription.js
│   │   └── Consultation.js
│   ├── routes/          # Routes API
│   │   ├── auth.js
│   │   ├── users.js
│   │   ├── appointments.js
│   │   ├── prescriptions.js
│   │   └── consultations.js
│   ├── middleware/      # Middlewares
│   │   ├── auth.js
│   │   └── errorHandler.js
│   ├── scripts/         # Scripts utilitaires
│   └── server.js        # Point d'entrée
├── uploads/             # Fichiers uploadés
├── .env.example         # Exemple de configuration
├── .gitignore
├── package.json
├── MONGODB_SETUP.md     # Guide MongoDB
└── README.md
```

## 🧪 Tests

```bash
# Lancer tous les tests
npm test

# Tests en mode watch
npm run test:watch

# Coverage
npm run test:coverage
```

## 🌐 Déploiement

### Variables d'environnement de production

```env
NODE_ENV=production
PORT=3002
MONGODB_URI=mongodb+srv://user:password@cluster.mongodb.net/medflow
JWT_SECRET=cle_secrete_production_tres_longue_et_complexe
CORS_ORIGINS=https://votre-app.com,https://admin.votre-app.com
```

### Docker (optionnel)

```dockerfile
# Dockerfile exemple
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY src ./src
EXPOSE 3002
CMD ["npm", "start"]
```

## 🔧 Scripts disponibles

```bash
npm start          # Démarrer en production
npm run dev        # Démarrer en développement
npm test           # Lancer les tests
npm run seed       # Peupler la base avec des données de test
```

## 🤝 Intégration avec le frontend Ionic

### Configuration CORS

Le backend est configuré pour accepter les requêtes du frontend Ionic :

```javascript
// CORS automatiquement configuré pour
const corsOrigins = [
  'http://localhost:8100',  // Ionic dev server
  'http://localhost:3002'   // Alternative
];
```

### Exemple d'utilisation dans Ionic

```typescript
// services/api.service.ts
import { HttpClient } from '@angular/common/http';

const API_BASE = 'http://localhost:3002/api';

// Connexion
this.http.post(`${API_BASE}/auth/login`, {
  email: 'user@example.com',
  password: 'password'
}).subscribe(response => {
  localStorage.setItem('token', response.token);
});

// Requête authentifiée
const headers = {
  'Authorization': `Bearer ${localStorage.getItem('token')}`
};

this.http.get(`${API_BASE}/appointments`, { headers })
  .subscribe(appointments => {
    // Traiter les rendez-vous
  });
```

## 🐛 Troubleshooting

### Problème : MongoDB connection failed
```bash
# Vérifier que MongoDB est démarré
net start MongoDB

# Vérifier la chaîne de connexion dans .env
MONGODB_URI=mongodb://localhost:27017/medflow
```

### Problème : JWT Token invalide
- Vérifiez que `JWT_SECRET` est défini dans `.env`
- Vérifiez que le token est envoyé dans le header `Authorization: Bearer TOKEN`

### Problème : CORS error
- Ajoutez l'URL de votre frontend dans `CORS_ORIGINS` dans `.env`

## 📞 Support

Pour toute question ou problème :

1. Vérifiez les logs du serveur
2. Consultez la documentation MongoDB
3. Vérifiez la configuration des variables d'environnement

## 📄 Licence

MIT License - Voir le fichier LICENSE pour plus de détails.

---

## 🚀 Démarrage rapide

```bash
# 1. Installer les dépendances
npm install

# 2. Configurer l'environnement
cp .env.example .env

# 3. Démarrer MongoDB (voir MONGODB_SETUP.md)

# 4. Démarrer le serveur
npm run dev

# 5. Tester l'API
curl http://localhost:3002/health
```

**🎉 Votre backend MedFlow est maintenant prêt !**