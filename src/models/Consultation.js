const mongoose = require('mongoose');

const consultationSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Le patient est requis']
  },
  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Le médecin est requis']
  },
  appointment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Appointment',
    required: false
  },
  date: {
    type: Date,
    default: Date.now,
    required: true
  },
  // Motif de consultation
  reason: {
    type: String,
    required: [true, 'Le motif de consultation est requis'],
    maxlength: [500, 'Le motif ne peut pas dépasser 500 caractères']
  },
  // Symptômes rapportés
  symptoms: {
    type: String,
    required: [true, 'Les symptômes sont requis'],
    maxlength: [1000, 'Les symptômes ne peuvent pas dépasser 1000 caractères']
  },
  // Examen physique
  physicalExamination: {
    type: String,
    maxlength: [1000, 'L\'examen physique ne peut pas dépasser 1000 caractères']
  },
  // Diagnostic principal
  primaryDiagnosis: {
    type: String,
    required: [true, 'Le diagnostic principal est requis'],
    maxlength: [500, 'Le diagnostic ne peut pas dépasser 500 caractères']
  },
  // Diagnostics secondaires
  secondaryDiagnoses: [{
    type: String,
    maxlength: [200, 'Un diagnostic secondaire ne peut pas dépasser 200 caractères']
  }],
  // Plan de traitement
  treatmentPlan: {
    type: String,
    required: [true, 'Le plan de traitement est requis'],
    maxlength: [1000, 'Le plan de traitement ne peut pas dépasser 1000 caractères']
  },
  // Signes vitaux
  vitals: {
    bloodPressure: {
      systolic: {
        type: Number,
        min: [60, 'Tension systolique trop basse'],
        max: [300, 'Tension systolique trop élevée']
      },
      diastolic: {
        type: Number,
        min: [40, 'Tension diastolique trop basse'],
        max: [200, 'Tension diastolique trop élevée']
      }
    },
    weight: {
      type: Number,
      min: [0, 'Le poids doit être positif'],
      max: [500, 'Poids invalide']
    },
    height: {
      type: Number,
      min: [50, 'Taille trop petite'],
      max: [250, 'Taille trop grande']
    },
    temperature: {
      type: Number,
      min: [30, 'Température trop basse'],
      max: [45, 'Température trop élevée']
    },
    heartRate: {
      type: Number,
      min: [30, 'Fréquence cardiaque trop basse'],
      max: [250, 'Fréquence cardiaque trop élevée']
    },
    respiratoryRate: {
      type: Number,
      min: [5, 'Fréquence respiratoire trop basse'],
      max: [60, 'Fréquence respiratoire trop élevée']
    },
    oxygenSaturation: {
      type: Number,
      min: [0, 'Saturation invalide'],
      max: [100, 'Saturation invalide']
    }
  },
  // Examens demandés
  orderedTests: [{
    testName: {
      type: String,
      required: true
    },
    testType: {
      type: String,
      enum: ['blood', 'urine', 'imaging', 'biopsy', 'other'],
      required: true
    },
    reason: String,
    urgency: {
      type: String,
      enum: ['routine', 'urgent', 'emergency'],
      default: 'routine'
    },
    orderedDate: {
      type: Date,
      default: Date.now
    },
    status: {
      type: String,
      enum: ['ordered', 'scheduled', 'completed', 'cancelled'],
      default: 'ordered'
    }
  }],
  // Médicaments prescrits (référence vers les prescriptions)
  prescriptions: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Prescription'
  }],
  // Suivi recommandé
  followUp: {
    recommended: {
      type: Boolean,
      default: false
    },
    timeframe: {
      type: String,
      enum: ['1_week', '2_weeks', '1_month', '3_months', '6_months', '1_year']
    },
    reason: String,
    instructions: String
  },
  // Notes privées du médecin
  privateNotes: {
    type: String,
    maxlength: [2000, 'Les notes privées ne peuvent pas dépasser 2000 caractères']
  },
  // Statut de la consultation
  status: {
    type: String,
    enum: ['in_progress', 'completed', 'cancelled'],
    default: 'in_progress'
  },
  // Durée de la consultation (en minutes)
  duration: {
    type: Number,
    min: [5, 'Durée minimale de 5 minutes'],
    max: [240, 'Durée maximale de 4 heures']
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual pour calculer l'IMC
consultationSchema.virtual('bmi').get(function() {
  if (this.vitals && this.vitals.weight && this.vitals.height) {
    const heightInMeters = this.vitals.height / 100;
    return (this.vitals.weight / (heightInMeters * heightInMeters)).toFixed(1);
  }
  return null;
});

// Virtual pour formater la tension artérielle
consultationSchema.virtual('bloodPressureFormatted').get(function() {
  if (this.vitals && this.vitals.bloodPressure) {
    return `${this.vitals.bloodPressure.systolic}/${this.vitals.bloodPressure.diastolic}`;
  }
  return null;
});

// Index pour optimiser les recherches
consultationSchema.index({ patient: 1, date: -1 });
consultationSchema.index({ doctor: 1, date: -1 });
consultationSchema.index({ date: -1 });
consultationSchema.index({ status: 1 });
consultationSchema.index({ appointment: 1 });

// Middleware pour calculer automatiquement la durée si non fournie
consultationSchema.pre('save', function(next) {
  if (this.isModified('status') && this.status === 'completed' && !this.duration) {
    // Calculer la durée basée sur les timestamps
    const now = new Date();
    const created = this.createdAt || now;
    this.duration = Math.round((now - created) / (1000 * 60)); // en minutes
  }
  next();
});

// Méthode statique pour obtenir les consultations d'un patient
consultationSchema.statics.findByPatient = function(patientId, options = {}) {
  const query = this.find({ patient: patientId });
  
  if (options.status) {
    query.where('status').equals(options.status);
  }
  
  if (options.fromDate) {
    query.where('date').gte(options.fromDate);
  }
  
  if (options.toDate) {
    query.where('date').lte(options.toDate);
  }
  
  return query.populate('doctor', 'name specialization')
              .populate('patient', 'name email dateOfBirth')
              .populate('prescriptions')
              .sort({ date: -1 });
};

// Méthode statique pour obtenir les consultations d'un médecin
consultationSchema.statics.findByDoctor = function(doctorId, options = {}) {
  const query = this.find({ doctor: doctorId });
  
  if (options.status) {
    query.where('status').equals(options.status);
  }
  
  if (options.fromDate) {
    query.where('date').gte(options.fromDate);
  }
  
  if (options.toDate) {
    query.where('date').lte(options.toDate);
  }
  
  return query.populate('patient', 'name email dateOfBirth phone')
              .populate('prescriptions')
              .sort({ date: -1 });
};

// Méthode pour marquer la consultation comme terminée
consultationSchema.methods.complete = function() {
  this.status = 'completed';
  if (!this.duration) {
    const now = new Date();
    const created = this.createdAt || now;
    this.duration = Math.round((now - created) / (1000 * 60));
  }
  return this.save();
};

module.exports = mongoose.model('Consultation', consultationSchema);