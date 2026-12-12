# JWT Login & Profile REST API

A clean, production-structured REST API built with **Node.js**, **Express**, **MongoDB (Mongoose)**, **bcryptjs**, **JSON Web Tokens (JWT)**, and **dotenv**.

## Project Structure

```text
JWT-Login-Profile-API/
├── server.js                  # Entry point (loads env, connects DB, starts HTTP server)
├── .env.example               # Environment variable template
├── package.json
├── postman/
│   └── JWT-Login-Profile-API.postman_collection.json
├── test/
│   └── auth.test.js           # Node built-in auth & protection tests
└── src/
    ├── app.js                 # Express app setup, middleware, routes, error handling
    ├── config/
    │   └── db.js              # MongoDB connection
    ├── controllers/
    │   ├── auth.controller.js # register, login, logout
    │   └── user.controller.js # getProfile
    ├── middleware/
    │   ├── auth.middleware.js # JWT Bearer token verification (protect)
    │   └── error.middleware.js# 404 & centralized error handler
    ├── models/
    │   └── user.model.js      # User schema, password hashing, comparePassword
    └── routes/
        ├── auth.routes.js     # /api/auth/*
        └── user.routes.js     # /api/users/*
```

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Update `MONGO_URI` and set a strong random `JWT_SECRET`.

3. Start the server:
   ```bash
   npm run dev
   ```

## Lab Walkthrough

### Hour 1 — Setup & Auth APIs
- **Project setup & packages**: `express`, `mongoose`, `jsonwebtoken`, `bcryptjs`, `dotenv`
- **Database connection**: `src/config/db.js`
- **User model**: `src/models/user.model.js` hashes passwords automatically in a `pre('save')` hook and hides `password` with `select: false` + `toJSON` transform
- **Register (`POST /api/auth/register`)**: validates input, rejects duplicate emails (`409`), creates user, returns JWT
- **Login (`POST /api/auth/login`)**: looks up user with `.select('+password')`, verifies password via `bcrypt.compare`, returns JWT

### Hour 2 — JWT, Middleware & Protected Routes
- **JWT creation**: `src/controllers/auth.controller.js` signs `{ id: user._id }` with `JWT_SECRET` and `JWT_EXPIRES_IN`
- **Auth middleware (`protect`)**: `src/middleware/auth.middleware.js` reads `Authorization: Bearer <token>`, verifies signature and expiry, loads the user from MongoDB, and attaches `req.user`
- **Protected profile (`GET /api/users/profile`)**: protected by `protect`; returns `401` without a valid token and `200` with the authenticated user's profile
- **Postman testing**: import `postman/JWT-Login-Profile-API.postman_collection.json` — `Register User` and `Login User` automatically save the returned JWT into the collection's `{{token}}` variable
- **Logout discussion**: `POST /api/auth/logout` is also protected. Because JWTs are stateless, clients log out by deleting the stored token; production systems that need immediate server-side revocation pair short-lived access tokens with refresh tokens or a Redis token blacklist (`jti`)

## API Endpoints

| Method | Endpoint             | Access    | Description                  |
| ------ | -------------------- | --------- | ---------------------------- |
| GET    | `/api/health`        | Public    | Server health check          |
| POST   | `/api/auth/register` | Public    | Register a new user          |
| POST   | `/api/auth/login`    | Public    | Log in and receive a JWT     |
| POST   | `/api/auth/logout`   | Protected | Stateless logout confirmation |
| GET    | `/api/users/profile` | Protected | Get logged-in user's profile |
