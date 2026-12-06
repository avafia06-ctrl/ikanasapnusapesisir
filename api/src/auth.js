const jwt = require("jsonwebtoken");

function signToken(user) {
  return jwt.sign(
    { sub: user.user_id, role: user.role, name: user.full_name },
    process.env.JWT_SECRET,
    { expiresIn: "12h" },
  );
}

function requireAuth(req, res, next) {
  const header = req.get("authorization") || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Silakan masuk terlebih dahulu." });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch (error) {
    if (error.name === "TokenExpiredError" || error.name === "JsonWebTokenError") {
      return res.status(401).json({ error: "Sesi tidak berlaku. Silakan masuk kembali." });
    }
    return next(error);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Anda tidak memiliki akses untuk tindakan ini." });
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole, signToken };
