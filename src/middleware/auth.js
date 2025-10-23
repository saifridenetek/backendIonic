const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Protéger les routes (authentification requise)
const protect = async (req, res, next) => {
  let token;

  // Vérifier la présence du token dans les headers
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // Extraire le token
      token = req.headers.authorization.split(' ')[1];

      // Vérifier et décoder le token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Récupérer l'utilisateur (sans le mot de passe)
      req.user = await User.findById(decoded.id).select('-password');

      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'Token invalide - utilisateur introuvable'
        });
      }

      // Vérifier si l'utilisateur est actif
      if (!req.user.isActive) {
        return res.status(401).json({
          success: false,
          message: 'Compte utilisateur désactivé'
        });
      }

      next();
    } catch (error) {
      console.error('Erreur d\'authentification:', error.message);
      
      if (error.name === 'JsonWebTokenError') {
        return res.status(401).json({
          success: false,
          message: 'Token invalide'
        });
      }
      
      if (error.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          message: 'Token expiré'
        });
      }

      return res.status(401).json({
        success: false,
        message: 'Erreur d\'authentification'
      });
    }
  } else {
    return res.status(401).json({
      success: false,
      message: 'Accès refusé - Token manquant'
    });
  }
};

// Autoriser seulement certains rôles
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Rôle ${req.user.role} non autorisé pour cette action`
      });
    }
    next();
  };
};

// Middleware pour vérifier si l'utilisateur peut accéder à ses propres données
const authorizeOwnerOrRole = (...authorizedRoles) => {
  return (req, res, next) => {
    const resourceUserId = req.params.userId || req.params.id;
    const currentUserId = req.user._id.toString();
    const userRole = req.user.role;

    // L'utilisateur peut accéder à ses propres données
    if (resourceUserId === currentUserId) {
      return next();
    }

    // Ou si l'utilisateur a un rôle autorisé
    if (authorizedRoles.includes(userRole)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Accès refusé - Vous ne pouvez accéder qu\'à vos propres données'
    });
  };
};

// Middleware pour les patients seulement
const patientOnly = (req, res, next) => {
  if (req.user.role !== 'patient') {
    return res.status(403).json({
      success: false,
      message: 'Accès refusé - Patients seulement'
    });
  }
  next();
};

// Middleware pour les médecins seulement
const doctorOnly = (req, res, next) => {
  if (req.user.role !== 'doctor') {
    return res.status(403).json({
      success: false,
      message: 'Accès refusé - Médecins seulement'
    });
  }
  next();
};

// Middleware pour les réceptionnistes et admins
const staffOnly = (req, res, next) => {
  if (!['receptionist', 'admin'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Accès refusé - Personnel autorisé seulement'
    });
  }
  next();
};

// Middleware pour les admins seulement
const adminOnly = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Accès refusé - Administrateurs seulement'
    });
  }
  next();
};

// Middleware pour vérifier l'appartenance des données patient
const checkPatientAccess = async (req, res, next) => {
  try {
    const patientId = req.params.patientId || req.body.patient;
    const userRole = req.user.role;
    const userId = req.user._id.toString();

    // Si c'est un admin, accès total
    if (userRole === 'admin') {
      return next();
    }

    // Si c'est le patient lui-même
    if (userRole === 'patient' && userId === patientId) {
      return next();
    }

    // Si c'est un médecin, vérifier qu'il a des RDV avec ce patient
    if (userRole === 'doctor') {
      const Appointment = require('../models/Appointment');
      const hasAppointment = await Appointment.findOne({
        patient: patientId,
        doctor: userId
      });

      if (hasAppointment) {
        return next();
      }
    }

    // Si c'est un réceptionniste, accès autorisé pour la gestion
    if (userRole === 'receptionist') {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Accès refusé - Vous n\'avez pas accès aux données de ce patient'
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Erreur lors de la vérification des permissions'
    });
  }
};

// Générer un token JWT
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });
};

module.exports = {
  protect,
  authorize,
  authorizeOwnerOrRole,
  patientOnly,
  doctorOnly,
  staffOnly,
  adminOnly,
  checkPatientAccess,
  generateToken
};