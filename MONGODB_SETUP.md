# 🗄️ Guide d'installation et configuration MongoDB pour MedFlow

## 📋 Prérequis

Vous avez déjà téléchargé **MongoDB Compass**, c'est parfait ! Maintenant nous devons installer MongoDB Server.

## 🚀 Installation MongoDB Server

### Option 1: Installation locale (Recommandée pour développement)

1. **Télécharger MongoDB Community Server**
   - Allez sur: https://www.mongodb.com/try/download/community
   - Sélectionnez votre OS (Windows/Mac/Linux)
   - Téléchargez la version la plus récente

2. **Installation sur Windows**
   ```bash
   # Exécutez le fichier .msi téléchargé
   # Suivez l'assistant d'installation
   # Cochez "Install MongoDB as a Service" pour démarrage automatique
   ```

3. **Vérifier l'installation**
   ```bash
   # Ouvrez PowerShell et testez
   mongod --version
   mongo --version
   ```

### Option 2: MongoDB Atlas (Cloud - Gratuit)

Si vous préférez une solution cloud gratuite :

1. Créez un compte sur https://www.mongodb.com/atlas
2. Créez un cluster gratuit
3. Configurez l'accès réseau (IP Whitelist)
4. Créez un utilisateur de base de données
5. Récupérez la chaîne de connexion

## 🔧 Configuration de la base de données MedFlow

### 1. Démarrer MongoDB (Installation locale)

```bash
# Windows - Démarrer le service
net start MongoDB

# Ou démarrer manuellement
mongod --dbpath "C:\data\db"
```

### 2. Connexion avec MongoDB Compass

1. **Ouvrez MongoDB Compass**
2. **Chaîne de connexion par défaut (local):**
   ```
   mongodb://localhost:27017
   ```
3. **Cliquez sur "Connect"**

### 3. Créer la base de données MedFlow

1. **Dans MongoDB Compass:**
   - Cliquez sur "Create Database"
   - Nom de la base: `medflow`
   - Nom de la première collection: `users`
   - Cliquez sur "Create Database"

2. **Ou via ligne de commande:**
   ```bash
   # Ouvrir MongoDB Shell
   mongo
   
   # Créer et utiliser la base de données
   use medflow
   
   # Créer une collection (automatique lors du premier insert)
   db.users.insertOne({name: "test"})
   
   # Lister les bases de données
   show dbs
   ```

## 📊 Structure des collections MedFlow

Notre application utilisera ces collections principales :

```javascript
// Collections principales
medflow
├── users           // Utilisateurs (patients, médecins, réceptionnistes, admins)
├── appointments    // Rendez-vous
├── prescriptions   // Ordonnances
├── consultations   // Consultations médicales
└── sessions        // Sessions utilisateur
```

## 🔐 Configuration de sécurité (Production)

### 1. Créer un utilisateur administrateur

```javascript
// Dans MongoDB Shell
use admin

db.createUser({
  user: "medflow_admin",
  pwd: "votre_mot_de_passe_securise",
  roles: [
    { role: "userAdminAnyDatabase", db: "admin" },
    { role: "readWriteAnyDatabase", db: "admin" }
  ]
})
```

### 2. Créer un utilisateur pour l'application

```javascript
// Utiliser la base medflow
use medflow

db.createUser({
  user: "medflow_app",
  pwd: "mot_de_passe_app",
  roles: [
    { role: "readWrite", db: "medflow" }
  ]
})
```

## ⚙️ Configuration du fichier .env

Créez un fichier `.env` dans le dossier backend :

```bash
# Base de données locale
MONGODB_URI=mongodb://localhost:27017/medflow

# Avec authentification (production)
MONGODB_URI=mongodb://medflow_app:mot_de_passe_app@localhost:27017/medflow

# MongoDB Atlas (cloud)
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/medflow?retryWrites=true&w=majority
```

## 🧪 Test de connexion

### 1. Test avec MongoDB Compass
- Connectez-vous à `mongodb://localhost:27017`
- Vérifiez que la base `medflow` existe
- Créez une collection de test

### 2. Test avec le backend Node.js

```bash
cd medflow-backend
npm install
npm run dev
```

Vous devriez voir :
```
🚀 Serveur MedFlow Backend démarré sur le port 3002
📱 Environnement: development
MongoDB connecté: localhost:27017
```

## 📝 Commandes utiles MongoDB

```bash
# Voir toutes les bases de données
show dbs

# Utiliser une base de données
use medflow

# Voir les collections
show collections

# Compter les documents dans une collection
db.users.countDocuments()

# Voir les index d'une collection
db.users.getIndexes()

# Supprimer une collection (ATTENTION!)
db.collection_name.drop()

# Sauvegarder la base de données
mongodump --db medflow --out ./backup

# Restaurer la base de données
mongorestore --db medflow ./backup/medflow
```

## 🔧 Optimisation et Index

Les index suivants seront créés automatiquement par l'application :

```javascript
// Index automatiques pour optimiser les performances
db.users.createIndex({ "email": 1 }, { unique: true })
db.appointments.createIndex({ "patient": 1, "date": 1 })
db.prescriptions.createIndex({ "patient": 1, "createdAt": -1 })
db.consultations.createIndex({ "doctor": 1, "date": -1 })
```

## 🚨 Troubleshooting

### Problème 1: MongoDB ne démarre pas
```bash
# Vérifier si le service est en cours
net start | findstr MongoDB

# Démarrer le service
net start MongoDB

# Ou créer le dossier de données
mkdir C:\data\db
```

### Problème 2: Connexion refusée
- Vérifiez que MongoDB est démarré
- Vérifiez le port (par défaut 27017)
- Vérifiez les paramètres de firewall

### Problème 3: Compass ne se connecte pas
- Utilisez `mongodb://localhost:27017` (pas `mongodb://127.0.0.1`)
- Vérifiez que MongoDB écoute sur toutes les interfaces

## 📚 Ressources utiles

- [Documentation MongoDB](https://docs.mongodb.com/)
- [MongoDB Compass Guide](https://docs.mongodb.com/compass/)
- [MongoDB University (Cours gratuits)](https://university.mongodb.com/)
- [MongoDB Atlas](https://www.mongodb.com/atlas)

## ✅ Checklist finale

- [ ] MongoDB Server installé
- [ ] MongoDB Compass connecté
- [ ] Base de données `medflow` créée
- [ ] Variables d'environnement configurées
- [ ] Test de connexion backend réussi
- [ ] Collections principales créées

Une fois ces étapes terminées, votre environnement MongoDB sera prêt pour le développement MedFlow ! 🎉