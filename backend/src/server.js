// src/server.js
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const cors=require("cors");
// auth/session controllers
const authRoutes = require('../controllers/authController');
const sessionRoutes = require('../controllers/sessionController');
const testRoutes = require('../controllers/testController');
// product controller
const productRouter = require('../controllers/productController');
const userRoutes = require('../controllers/userController');
// auth middleware
const authMiddleware = require('../middleware/authMiddleware');
const productHistoryRoute = require('../controllers/productHistoryController');


const app = express();
app.use(cors({
  origin: 'http://localhost:5173', // frontend origin
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key']
}))
// middlewares
app.use(cookieParser());
app.use(express.json());                // for application/json
app.use(express.urlencoded({ extended: true }));

// health
app.get('/', (req, res) => res.send('SCM backend OK'));

// auth & session (no auth required)
app.use('/api/auth', authRoutes);
app.use('/api/auth', sessionRoutes);
app.use('/api/test', testRoutes);
// products — all product routes require authentication
// this ensures req.user is present for any route defined in productController
app.use('/api/products', authMiddleware, productRouter);
app.use('/api/history', productHistoryRoute);
app.use('/api/users', userRoutes);
// NOTE: if you prefer to protect only specific routes inside productController,
// remove authMiddleware here and add it per-route inside productController instead.

const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/scm_db';

mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => {
    console.log('Connected to MongoDB');
    app.listen(PORT, () => console.log(`Server listening on ${PORT}`));
  })
  .catch(err => {
    console.error('Mongo connection error:', err);
    process.exit(1);
  });
