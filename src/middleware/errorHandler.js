// Middleware de gestion centralisée des erreurs

const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log de l'erreur pour le debug
  console.error(err);

  // Erreur de cast MongoDB (ObjectId invalide)
  if (err.name === 'CastError') {
    const message = 'Ressource introuvable';
    error = {
      message,
      statusCode: 404
    };
  }

  // Erreur de duplication MongoDB (champ unique)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    const value = err.keyValue[field];
    const message = `${field === 'email' ? 'Email' : field} '${value}' déjà utilisé`;
    error = {
      message,
      statusCode: 400
    };
  }

  // Erreur de validation MongoDB
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors).map(val => val.message).join(', ');
    error = {
      message,
      statusCode: 400
    };
  }

  // Erreur JWT
  if (err.name === 'JsonWebTokenError') {
    const message = 'Token d\'authentification invalide';
    error = {
      message,
      statusCode: 401
    };
  }

  // Token JWT expiré
  if (err.name === 'TokenExpiredError') {
    const message = 'Token d\'authentification expiré';
    error = {
      message,
      statusCode: 401
    };
  }

  // Erreur de permission
  if (err.name === 'PermissionError') {
    const message = 'Permissions insuffisantes';
    error = {
      message,
      statusCode: 403
    };
  }

  // Erreur de limite de taille de fichier
  if (err.code === 'LIMIT_FILE_SIZE') {
    const message = 'Fichier trop volumineux';
    error = {
      message,
      statusCode: 400
    };
  }

  // Erreur de connexion MongoDB
  if (err.name === 'MongoNetworkError') {
    const message = 'Erreur de connexion à la base de données';
    error = {
      message,
      statusCode: 500
    };
  }

  // Erreur de syntaxe JSON
  if (err.type === 'entity.parse.failed') {
    const message = 'Format JSON invalide';
    error = {
      message,
      statusCode: 400
    };
  }

  // Réponse d'erreur formatée
  res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || 'Erreur serveur interne',
    ...(process.env.NODE_ENV === 'development' && {
      stack: err.stack,
      error: err
    })
  });
};

// Middleware pour capturer les erreurs 404
const notFound = (req, res, next) => {
  const error = new Error(`Route ${req.originalUrl} introuvable`);
  error.statusCode = 404;
  next(error);
};

// Middleware pour les erreurs asynchrones
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// Classe d'erreur personnalisée
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

// Erreurs spécifiques au domaine médical
class MedicalError extends AppError {
  constructor(message, statusCode = 400) {
    super(message, statusCode);
    this.name = 'MedicalError';
  }
}

class PatientNotFoundError extends AppError {
  constructor(patientId) {
    super(`Patient avec l'ID ${patientId} introuvable`, 404);
    this.name = 'PatientNotFoundError';
  }
}

class AppointmentConflictError extends AppError {
  constructor(message = 'Conflit de rendez-vous détecté') {
    super(message, 409);
    this.name = 'AppointmentConflictError';
  }
}

class PrescriptionExpiredError extends AppError {
  constructor(prescriptionId) {
    super(`Ordonnance ${prescriptionId} expirée`, 400);
    this.name = 'PrescriptionExpiredError';
  }
}

class UnauthorizedAccessError extends AppError {
  constructor(message = 'Accès non autorisé') {
    super(message, 403);
    this.name = 'UnauthorizedAccessError';
  }
}

// Validator pour les ID MongoDB
const validateObjectId = (id, fieldName = 'ID') => {
  const mongoose = require('mongoose');
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`${fieldName} invalide`, 400);
  }
};

// Validator pour les dates
const validateDate = (date, fieldName = 'Date') => {
  const parsedDate = new Date(date);
  if (isNaN(parsedDate.getTime())) {
    throw new AppError(`${fieldName} invalide`, 400);
  }
  return parsedDate;
};

// Validator pour les emails
const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new AppError('Format d\'email invalide', 400);
  }
};

// Validator pour les numéros de téléphone
const validatePhone = (phone) => {
  const phoneRegex = /^[\+]?[1-9][\d]{0,15}$/;
  if (!phoneRegex.test(phone)) {
    throw new AppError('Format de numéro de téléphone invalide', 400);
  }
};

module.exports = {
  errorHandler,
  notFound,
  asyncHandler,
  AppError,
  MedicalError,
  PatientNotFoundError,
  AppointmentConflictError,
  PrescriptionExpiredError,
  UnauthorizedAccessError,
  validateObjectId,
  validateDate,
  validateEmail,
  validatePhone
};