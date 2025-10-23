const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Import models
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const Prescription = require('../models/Prescription');
const Consultation = require('../models/Consultation');

// Connexion à MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/medflow');
    console.log('✅ MongoDB connecté pour le seeding');
  } catch (error) {
    console.error('❌ Erreur de connexion MongoDB:', error.message);
    process.exit(1);
  }
};

// Données de test
const seedData = {
  users: [
    // Administrateurs
    {
      name: 'Admin Principal',
      email: 'admin@medflow.com',
      password: 'admin123',
      role: 'admin',
      phone: '+33123456789',
      isActive: true
    },
    
    // Médecins
    {
      name: 'Dr. Marie Dupont',
      email: 'marie.dupont@clinique.com',
      password: 'mdp123',
      role: 'doctor',
      phone: '+33123456780',
      specialization: 'Cardiologie',
      licenseNumber: 'MD001234',
      isActive: true
    },
    {
      name: 'Dr. Jean Martin',
      email: 'jean.martin@clinique.com',
      password: 'mdp456',
      role: 'doctor',
      phone: '+33123456781',
      specialization: 'Médecine générale',
      licenseNumber: 'MD005678',
      isActive: true
    },
    {
      name: 'Dr. Sarah Wilson',
      email: 'sarah.wilson@clinique.com',
      password: 'mdp789',
      role: 'doctor',
      phone: '+33123456782',
      specialization: 'Pédiatrie',
      licenseNumber: 'MD009012',
      isActive: true
    },

    // Réceptionnistes
    {
      name: 'Sophie Laurent',
      email: 'sophie.laurent@clinique.com',
      password: 'rec123',
      role: 'receptionist',
      phone: '+33123456783',
      isActive: true
    },
    {
      name: 'Thomas Moreau',
      email: 'thomas.moreau@clinique.com',
      password: 'rec456',
      role: 'receptionist',
      phone: '+33123456784',
      isActive: true
    },

    // Patients
    {
      name: 'Sophie Bernard',
      email: 'sophie.bernard@email.com',
      password: 'patient123',
      role: 'patient',
      phone: '+33123456785',
      dateOfBirth: new Date('1985-06-15'),
      gender: 'F',
      address: {
        street: '123 Rue de la Paix',
        city: 'Paris',
        postalCode: '75001',
        country: 'France'
      },
      emergencyContact: {
        name: 'Pierre Bernard',
        phone: '+33123456786',
        relationship: 'Époux'
      },
      isActive: true
    },
    {
      name: 'Marie Dubois',
      email: 'marie.dubois@email.com',
      password: 'patient456',
      role: 'patient',
      phone: '+33123456787',
      dateOfBirth: new Date('1990-03-22'),
      gender: 'F',
      address: {
        street: '456 Avenue des Champs',
        city: 'Lyon',
        postalCode: '69001',
        country: 'France'
      },
      emergencyContact: {
        name: 'Jean Dubois',
        phone: '+33123456788',
        relationship: 'Père'
      },
      isActive: true
    },
    {
      name: 'Pierre Durand',
      email: 'pierre.durand@email.com',
      password: 'patient789',
      role: 'patient',
      phone: '+33123456789',
      dateOfBirth: new Date('1978-11-08'),
      gender: 'M',
      address: {
        street: '789 Boulevard Saint-Michel',
        city: 'Marseille',
        postalCode: '13001',
        country: 'France'
      },
      emergencyContact: {
        name: 'Anne Durand',
        phone: '+33123456790',
        relationship: 'Épouse'
      },
      isActive: true
    },
    {
      name: 'Julie Leroy',
      email: 'julie.leroy@email.com',
      password: 'patient012',
      role: 'patient',
      phone: '+33123456791',
      dateOfBirth: new Date('1995-08-14'),
      gender: 'F',
      address: {
        street: '321 Rue du Commerce',
        city: 'Toulouse',
        postalCode: '31000',
        country: 'France'
      },
      emergencyContact: {
        name: 'Marc Leroy',
        phone: '+33123456792',
        relationship: 'Frère'
      },
      isActive: true
    }
  ]
};

// Fonction pour vider la base de données
const clearDatabase = async () => {
  try {
    await User.deleteMany({});
    await Appointment.deleteMany({});
    await Prescription.deleteMany({});
    await Consultation.deleteMany({});
    console.log('🗑️  Base de données vidée');
  } catch (error) {
    console.error('❌ Erreur lors du vidage:', error.message);
  }
};

// Fonction pour créer les utilisateurs
const createUsers = async () => {
  try {
    console.log('👥 Création des utilisateurs...');
    
    const users = [];
    
    for (const userData of seedData.users) {
      // Hash du mot de passe
      const salt = await bcrypt.genSalt(12);
      userData.password = await bcrypt.hash(userData.password, salt);
      
      const user = await User.create(userData);
      users.push(user);
      
      console.log(`   ✅ ${user.role}: ${user.name} (${user.email})`);
    }
    
    console.log(`📊 ${users.length} utilisateurs créés`);
    return users;
    
  } catch (error) {
    console.error('❌ Erreur lors de la création des utilisateurs:', error.message);
    throw error;
  }
};

// Fonction pour créer des rendez-vous de test
const createAppointments = async (users) => {
  try {
    console.log('📅 Création des rendez-vous...');
    
    const doctors = users.filter(u => u.role === 'doctor');
    const patients = users.filter(u => u.role === 'patient');
    const receptionists = users.filter(u => u.role === 'receptionist');
    
    const appointments = [];
    
    // Rendez-vous pour aujourd'hui
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const appointmentsData = [
      {
        patient: patients[0]._id, // Sophie Bernard
        doctor: doctors[0]._id,   // Dr. Marie Dupont
        date: new Date(today.getTime() + 1 * 24 * 60 * 60 * 1000), // Demain
        time: '09:00',
        duration: 30,
        type: 'consultation',
        status: 'scheduled',
        reason: 'Consultation cardiologique de contrôle',
        notes: 'Suivi hypertension artérielle',
        isFirstVisit: false,
        createdBy: 'receptionist',
        receptionist: receptionists[0]._id
      },
      {
        patient: patients[1]._id, // Marie Dubois
        doctor: doctors[1]._id,   // Dr. Jean Martin
        date: new Date(today.getTime() + 1 * 24 * 60 * 60 * 1000), // Demain
        time: '10:30',
        duration: 45,
        type: 'consultation',
        status: 'confirmed',
        reason: 'Consultation de médecine générale',
        notes: 'Première consultation',
        isFirstVisit: true,
        createdBy: 'receptionist',
        receptionist: receptionists[0]._id
      },
      {
        patient: patients[2]._id, // Pierre Durand
        doctor: doctors[2]._id,   // Dr. Sarah Wilson
        date: new Date(today.getTime() + 2 * 24 * 60 * 60 * 1000), // Après-demain
        time: '14:00',
        duration: 30,
        type: 'controle',
        status: 'scheduled',
        reason: 'Contrôle pédiatrique annuel',
        notes: 'Vaccination à vérifier',
        isFirstVisit: false,
        createdBy: 'patient'
      },
      {
        patient: patients[3]._id, // Julie Leroy
        doctor: doctors[0]._id,   // Dr. Marie Dupont
        date: new Date(today.getTime() + 3 * 24 * 60 * 60 * 1000), // Dans 3 jours
        time: '16:30',
        duration: 30,
        type: 'consultation',
        status: 'scheduled',
        reason: 'Douleurs thoraciques',
        notes: 'Urgence relative',
        isFirstVisit: true,
        isUrgent: true,
        createdBy: 'doctor'
      }
    ];
    
    for (const appointmentData of appointmentsData) {
      const appointment = await Appointment.create(appointmentData);
      appointments.push(appointment);
      
      console.log(`   ✅ RDV: ${appointment.patient} avec ${appointment.doctor} le ${appointment.date.toLocaleDateString()}`);
    }
    
    console.log(`📊 ${appointments.length} rendez-vous créés`);
    return appointments;
    
  } catch (error) {
    console.error('❌ Erreur lors de la création des rendez-vous:', error.message);
    throw error;
  }
};

// Fonction pour créer des prescriptions de test
const createPrescriptions = async (users) => {
  try {
    console.log('💊 Création des prescriptions...');
    
    const doctors = users.filter(u => u.role === 'doctor');
    const patients = users.filter(u => u.role === 'patient');
    
    const prescriptions = [];
    
    const prescriptionsData = [
      {
        patient: patients[0]._id, // Sophie Bernard
        doctor: doctors[0]._id,   // Dr. Marie Dupont
        date: new Date(),
        diagnosis: 'Hypertension artérielle essentielle',
        medications: [
          {
            name: 'Lisinopril',
            dosage: '10mg',
            frequency: '1 fois par jour',
            duration: '3 mois',
            instructions: 'À prendre le matin avant le petit-déjeuner'
          },
          {
            name: 'Amlodipine',
            dosage: '5mg',
            frequency: '1 fois par jour',
            duration: '3 mois',
            instructions: 'À prendre le soir'
          }
        ],
        notes: 'Contrôle de la tension artérielle dans 1 mois. Réduire le sel.',
        vitals: {
          bloodPressure: {
            systolic: 140,
            diastolic: 90
          },
          weight: 68,
          height: 165
        },
        status: 'active'
      },
      {
        patient: patients[1]._id, // Marie Dubois
        doctor: doctors[1]._id,   // Dr. Jean Martin
        date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Il y a une semaine
        diagnosis: 'Infection des voies respiratoires supérieures',
        medications: [
          {
            name: 'Amoxicilline',
            dosage: '500mg',
            frequency: '3 fois par jour',
            duration: '7 jours',
            instructions: 'Avec les repas'
          },
          {
            name: 'Paracétamol',
            dosage: '1g',
            frequency: 'En cas de fièvre',
            duration: '7 jours',
            instructions: 'Maximum 4 fois par jour'
          }
        ],
        notes: 'Repos recommandé. Retour si aggravation.',
        vitals: {
          bloodPressure: {
            systolic: 120,
            diastolic: 80
          },
          weight: 62,
          height: 170,
          temperature: 38.2
        },
        status: 'completed'
      }
    ];
    
    for (const prescriptionData of prescriptionsData) {
      const prescription = await Prescription.create(prescriptionData);
      prescriptions.push(prescription);
      
      console.log(`   ✅ Ordonnance: ${prescription.diagnosis} pour patient ${prescription.patient}`);
    }
    
    console.log(`📊 ${prescriptions.length} prescriptions créées`);
    return prescriptions;
    
  } catch (error) {
    console.error('❌ Erreur lors de la création des prescriptions:', error.message);
    throw error;
  }
};

// Fonction principale de seeding
const seedDatabase = async () => {
  try {
    console.log('🌱 Démarrage du seeding de la base de données MedFlow...\n');
    
    await connectDB();
    
    // Demander confirmation avant de vider la base
    console.log('⚠️  ATTENTION: Cette opération va vider toute la base de données !');
    console.log('   Appuyez sur Ctrl+C pour annuler ou attendez 5 secondes...\n');
    
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    await clearDatabase();
    
    const users = await createUsers();
    await createAppointments(users);
    await createPrescriptions(users);
    
    console.log('\n🎉 Seeding terminé avec succès !');
    console.log('\n📋 Comptes de test créés:');
    console.log('👑 Admin: admin@medflow.com / admin123');
    console.log('👨‍⚕️ Médecin: marie.dupont@clinique.com / mdp123');
    console.log('👨‍⚕️ Médecin: jean.martin@clinique.com / mdp456');
    console.log('🏥 Réceptionniste: sophie.laurent@clinique.com / rec123');
    console.log('👤 Patient: sophie.bernard@email.com / patient123');
    console.log('👤 Patient: marie.dubois@email.com / patient456');
    
    console.log('\n🚀 Vous pouvez maintenant démarrer l\'application !');
    
  } catch (error) {
    console.error('❌ Erreur lors du seeding:', error.message);
  } finally {
    process.exit(0);
  }
};

// Exécuter le seeding si le script est appelé directement
if (require.main === module) {
  seedDatabase();
}

module.exports = { seedDatabase };