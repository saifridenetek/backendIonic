const mongoose = require('mongoose');

const prescriptionSchema = new mongoose.Schema({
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
  consultation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Consultation',
    required: false
  },
  date: {
    type: Date,
    default: Date.now,
    required: true
  },
  diagnosis: {
    type: String,
    required: [true, 'Le diagnostic est requis'],
    maxlength: [500, 'Le diagnostic ne peut pas dépasser 500 caractères']
  },
  medications: [{
    name: {
      type: String,
      required: [true, 'Le nom du médicament est requis']
    },
    dosage: {
      type: String,
      required: [true, 'La posologie est requise']
    },
    frequency: {
      type: String,
      required: [true, 'La fréquence est requise']
    },
    duration: {
      type: String,
      required: [true, 'La durée est requise']
    },
    instructions: {
      type: String,
      maxlength: [200, 'Les instructions ne peuvent pas dépasser 200 caractères']
    }
  }],
  notes: {
    type: String,
    maxlength: [1000, 'Les notes ne peuvent pas dépasser 1000 caractères']
  },
  vitals: {
    bloodPressure: {
      systolic: Number,
      diastolic: Number
    },
    weight: {
      type: Number,
      min: [0, 'Le poids doit être positif']
    },
    height: {
      type: Number,
      min: [0, 'La taille doit être positive']
    },
    temperature: {
      type: Number,
      min: [30, 'Température invalide'],
      max: [45, 'Température invalide']
    },
    heartRate: {
      type: Number,
      min: [30, 'Fréquence cardiaque invalide'],
      max: [200, 'Fréquence cardiaque invalide']
    }
  },
  status: {
    type: String,
    enum: ['active', 'completed', 'cancelled'],
    default: 'active'
  },
  // Informations de validité
  validUntil: {
    type: Date,
    required: false
  },
  // Renouvellements
  renewals: [{
    renewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    renewedAt: {
      type: Date,
      default: Date.now
    },
    reason: String,
    modifications: String
  }],
  // Signature électronique
  digitalSignature: {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    signedAt: {
      type: Date,
      default: Date.now
    },
    hash: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual pour calculer l'IMC si poids et taille sont disponibles
prescriptionSchema.virtual('bmi').get(function() {
  if (this.vitals && this.vitals.weight && this.vitals.height) {
    const heightInMeters = this.vitals.height / 100;
    return (this.vitals.weight / (heightInMeters * heightInMeters)).toFixed(1);
  }
  return null;
});

// Virtual pour formater la tension artérielle
prescriptionSchema.virtual('bloodPressureFormatted').get(function() {
  if (this.vitals && this.vitals.bloodPressure) {
    return `${this.vitals.bloodPressure.systolic}/${this.vitals.bloodPressure.diastolic}`;
  }
  return null;
});

// Virtual pour vérifier si l'ordonnance est expirée
prescriptionSchema.virtual('isExpired').get(function() {
  if (this.validUntil) {
    return new Date() > this.validUntil;
  }
  return false;
});

// Index pour optimiser les recherches
prescriptionSchema.index({ patient: 1, createdAt: -1 });
prescriptionSchema.index({ doctor: 1, createdAt: -1 });
prescriptionSchema.index({ date: -1 });
prescriptionSchema.index({ status: 1 });

// Middleware pour définir la date de validité par défaut (1 an)
prescriptionSchema.pre('save', function(next) {
  if (this.isNew && !this.validUntil) {
    this.validUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 an
  }
  next();
});

// Méthode statique pour rechercher les ordonnances d'un patient
prescriptionSchema.statics.findByPatient = function(patientId, options = {}) {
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
              .populate('patient', 'name email')
              .sort({ date: -1 });
};

// Méthode pour renouveler une ordonnance
prescriptionSchema.methods.renew = function(doctorId, reason, modifications) {
  this.renewals.push({
    renewedBy: doctorId,
    reason,
    modifications
  });
  
  // Étendre la validité de 1 an
  this.validUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  
  return this.save();
};

module.exports = mongoose.model('Prescription', prescriptionSchema);