// Dipakai sequelize-cli. DATABASE_URL datang dari lingkungan, tidak pernah ditulis di sini.
const dasar = {
  use_env_variable: "DATABASE_URL",
  dialect: "postgres",
  dialectOptions: { ssl: { require: true, rejectUnauthorized: false } },
  logging: false,
};

module.exports = { development: dasar, test: dasar, production: dasar };
