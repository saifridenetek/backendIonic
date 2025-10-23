const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

// Import middleware first
const { errorHandler } = require('./middleware/errorHandler');

// Try to import routes with error handling
let authRoutes, userRoutes, patientRoutes, appointmentRoutes, prescriptionRoutes, consultationRoutes, protect;

try {
  authRoutes = require('./routes/auth');
  userRoutes = require('./routes/users');
  patientRoutes = require('./routes/patients');
  appointmentRoutes = require('./routes/appointments');
  prescriptionRoutes = require('./routes/prescriptions');
  consultationRoutes = require('./routes/consultations');
  
  // Import auth middleware
  const authMiddleware = require('./middleware/auth');
  protect = authMiddleware.protect;
  
  console.log('✅ Tous les modules ont été importés avec succès');
} catch (error) {
  console.error('❌ Erreur lors de l\'import des modules:', error.message);
  console.log('Le serveur démarrera en mode minimal...');
}

const app = express();

// Security middleware
app.use(helmet());

// Rate limiting
const limiter = rateLimit({
  windowMs: (process.env.RATE_LIMIT_WINDOW || 15) * 60 * 1000, // 15 minutes
  max: process.env.RATE_LIMIT_MAX_REQUESTS || 100, // limit each IP to 100 requests per windowMs
  message: {
    error: 'Trop de requêtes depuis cette IP, veuillez réessayer plus tard.'
  }
});
app.use('/api/', limiter);

// CORS configuration
const corsOptions = {
  origin: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : ['http://localhost:8100'],
  credentials: true,
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Static files
app.use('/uploads', express.static('uploads'));

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    message: 'MedFlow Backend API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// API routes (seulement si les modules sont disponibles)
if (authRoutes) {
  app.use('/api/auth', authRoutes);
  console.log('✅ Route auth configurée');
}

if (userRoutes && protect) {
  app.use('/api/users', protect, userRoutes);
  console.log('✅ Route users configurée');
}

if (patientRoutes && protect) {
  app.use('/api/patients', protect, patientRoutes);
  console.log('✅ Route patients configurée');
}

if (appointmentRoutes && protect) {
  app.use('/api/appointments', protect, appointmentRoutes);
  console.log('✅ Route appointments configurée');
}

if (prescriptionRoutes && protect) {
  app.use('/api/prescriptions', protect, prescriptionRoutes);
  console.log('✅ Route prescriptions configurée');
}

if (consultationRoutes && protect) {
  app.use('/api/consultations', protect, consultationRoutes);
  console.log('✅ Route consultations configurée');
}

// 404 handler for undefined routes
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} introuvable`
  });
});

// Global error handler
app.use(errorHandler);

// Database connection
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/medflow');
    console.log(`MongoDB connecté: ${conn.connection.host}`);
  } catch (error) {
    console.error('Erreur de connexion MongoDB:', error.message);
    process.exit(1);
  }
};

// Connect to database
connectDB();

// Start server
const PORT = process.env.PORT || 3007;
const server = app.listen(PORT, () => {
  console.log(`🚀 Serveur MedFlow Backend démarré sur le port ${PORT}`);
  console.log(`📱 Environnement: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔗 Health check: http://localhost:${PORT}/health`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.log(`Erreur: ${err.message}`);
  server.close(() => {
    process.exit(1);
  });
});

module.exports = app;