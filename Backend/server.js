const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { OAuth2Client } = require("google-auth-library");

const PORT = Number(process.env.PORT || 3000);
const ROOT = path.resolve(__dirname, "..");
const DATA_FILE = path.join(__dirname, "data.json");
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const OTP_FROM_EMAIL = process.env.OTP_FROM_EMAIL || "";
const googleClient = new OAuth2Client();

const sessions = new Map();
const rateLimits = new Map();
const otps = new Map();
const SEED_WORKERS = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "Frontend", "src", "data", "workers.json"), "utf8")); }
  catch (error) { console.error("Could not load Frontend/src/data/workers.json:", error.message); return []; }
})();
const WORKER_SERVICES = ["Electrical", "Plumbing", "Painting", "Construction", "Carpentry", "Cleaning", "Gardening", "Appliances"];

function joinedWorker(user) {
  const profile = user.workerProfile;
  return { id: user.id, name: user.name, service: profile.service, title: profile.title, area: profile.area, distance: "", distanceKm: 999, rating: null, reviews: 0, experience: profile.experience, rate: profile.rate, badge: "Joined WorkSpot", skills: [], color: "#dbe8f2", photo: null, description: profile.description, joined: true, createdAt: profile.createdAt };
}

function workerDirectory(database) {
  const joined = database.users.filter((item) => item.role === "customer" && !item.blocked && item.workerProfile).map(joinedWorker);
  return [...SEED_WORKERS, ...joined];
}

function findWorker(database, id) {
  return workerDirectory(database).find((worker) => worker.id === id) || null;
}
const BOOKING_STATUSES = new Set(["Requested", "Accepted", "In Progress", "Completed", "Cancelled", "Rejected"]);

function createId() {
  return crypto.randomUUID();
}

function currentTime() {
  return new Date().toISOString();
}

function readDatabase() {
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    data.users ??= [];
    data.categories ??= [];
    data.products ??= [];
    data.bookings ??= [];
    return data;
  } catch {
    return { users: [], categories: [], products: [], bookings: [] };
  }
}

function writeDatabase(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), {
    mode: 0o600,
  });
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, key) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(`${salt}:${key.toString("hex")}`);
    });
  });
}

async function checkPassword(password, storedHash) {
  try {
    const [salt, savedKey] = storedHash.split(":");
    const passwordHash = await hashPassword(password, salt);
    const currentKey = Buffer.from(passwordHash.split(":")[1], "hex");
    const savedKeyBuffer = Buffer.from(savedKey, "hex");

    return crypto.timingSafeEqual(currentKey, savedKeyBuffer);
  } catch {
    return false;
  }
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });

  response.end(JSON.stringify(data));
}

function sendError(response, statusCode, message) {
  sendJson(response, statusCode, {
    error: { message },
  });
}

function getCookies(request) {
  const cookieHeader = request.headers.cookie || "";

  return Object.fromEntries(
    cookieHeader
      .split(";")
      .map((item) => item.trim().split("=").map(decodeURIComponent))
      .filter((parts) => parts.length === 2)
  );
}

function getPublicUser(user) {
  const { passwordHash, googleSub, ...publicData } = user;
  return publicData;
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk;

      if (body.length > 16 * 1024 * 1024) {
        reject(new Error("Request is too large."));
      }
    });

    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Invalid JSON."));
      }
    });
  });
}

function requireUser(request, response, requiredRole) {
  const sessionId = getCookies(request).sid;
  const session = sessions.get(sessionId);

  const user =
    session && session.expires > Date.now()
      ? readDatabase().users.find((item) => item.id === session.userId)
      : null;

  if (!user) {
    sendError(response, 401, "Please sign in to continue.");
    return null;
  }

  if (user.blocked) {
    sessions.delete(sessionId);

    response.setHeader(
      "Set-Cookie",
      "sid=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"
    );

    sendError(response, 403, "This account is blocked.");
    return null;
  }

  if (requiredRole && user.role !== requiredRole) {
    sendError(response, 403, "You do not have permission to access this page.");
    return null;
  }

  return user;
}

function checkRateLimit(request, response, action, maxAttempts = 8) {
  const address = request.socket.remoteAddress || "local";
  const key = `${address}:${action}`;

  let record = rateLimits.get(key);

  if (!record || record.expiresAt < Date.now()) {
    record = {
      attempts: 0,
      expiresAt: Date.now() + 15 * 60 * 1000,
    };
  }

  record.attempts += 1;
  rateLimits.set(key, record);

  if (record.attempts > maxAttempts) {
    const waitSeconds = Math.ceil((record.expiresAt - Date.now()) / 1000);

    response.setHeader("Retry-After", waitSeconds);
    sendError(response, 429, "Too many attempts. Please wait and try again.");
    return false;
  }

  return true;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || "");
}

function cleanText(value, maxLength = 160) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().slice(0, maxLength);
}

function pageInfo(url, defaultLimit = 10) {
  const requestedPage = Number(url.searchParams.get("page") || 1);
  const requestedLimit = Number(url.searchParams.get("limit") || defaultLimit);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const limit = Number.isSafeInteger(requestedLimit) ? Math.min(50, Math.max(1, requestedLimit)) : defaultLimit;
  return { page, limit };
}

function pageResult(items, page, limit) {
  const pages = Math.max(1, Math.ceil(items.length / limit));
  const safePage = Math.min(page, pages);
  return {
    items: items.slice((safePage - 1) * limit, safePage * limit),
    total: items.length,
    page: safePage,
    limit,
    pages,
  };
}

function validPrice(value) {
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 && price <= 10000000 && Math.abs(Math.round(price * 100) - price * 100) < 1e-7;
}

function activeCategory(database, id) {
  return database.categories.find((category) => category.id === id && !category.deletedAt && !category.suspended);
}

function activeProduct(database, id) {
  const product = database.products.find((item) => item.id === id && !item.deletedAt && item.published && !item.blocked);
  return product && activeCategory(database, product.categoryId) ? product : null;
}

function validUploadedImage(image) {
  if (typeof image !== "string" || !/^\/api\/uploads\/products\/[a-f0-9-]+\.(?:jpg|png|webp)$/i.test(image)) return false;
  return fs.existsSync(path.join(__dirname, "uploads", "products", path.basename(image)));
}

function publicProduct(product, database) {
  const category = activeCategory(database, product.categoryId);
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    categoryId: product.categoryId,
    categoryName: category?.name || "Unavailable category",
    stock: product.stock,
    published: product.published,
    blocked: Boolean(product.blocked),
    images: product.images || [],
    highlights: product.highlights || [],
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

function adminProduct(product, database) {
  return { ...publicProduct(product, database), deletedAt: product.deletedAt || null };
}

async function createOtp(key, recipient, purpose = "email verification") {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = crypto.createHash("sha256").update(code).digest("hex");

  if (!RESEND_API_KEY || !OTP_FROM_EMAIL) {
    throw new Error("Email is not configured. Set RESEND_API_KEY and OTP_FROM_EMAIL in Backend/.env.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: OTP_FROM_EMAIL,
      to: [recipient],
      subject: "Your WorkSpot verification code",
      text: `Your WorkSpot ${purpose} code is ${code}. It expires in 5 minutes. If you did not request this code, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;color:#14213d"><h2>WorkSpot verification</h2><p>Your ${purpose} code is:</p><p style="font-size:30px;font-weight:bold;letter-spacing:8px">${code}</p><p>This code expires in 5 minutes. If you did not request it, ignore this email.</p></div>`,
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("OTP email provider error:", response.status, detail.slice(0, 400));
    throw new Error("Could not send the verification email. Check the email provider settings and sender address.");
  }

  otps.set(key, {
    hash: codeHash,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  console.log(`Verification code email sent to ${recipient}.`);
}

function isValidOtp(key, code) {
  const savedOtp = otps.get(key);

  if (!savedOtp || savedOtp.expiresAt < Date.now()) {
    return false;
  }

  const enteredHash = crypto
    .createHash("sha256")
    .update(String(code || ""))
    .digest("hex");

  return savedOtp.hash === enteredHash;
}

function setSessionCookie(response, sessionId) {
  const secureFlag =
    process.env.NODE_ENV === "production" ? "; Secure" : "";

  response.setHeader(
    "Set-Cookie",
    `sid=${sessionId}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800${secureFlag}`
  );
}

async function handleApi(request, response, url, body) {
  const pathname = url.pathname;
  const method = request.method;

  const uploadMatch = pathname.match(/^\/api\/uploads\/products\/([a-f0-9-]+\.(?:jpg|png|webp))$/i);
  if (uploadMatch && method === "GET") {
    const uploadPath = path.join(__dirname, "uploads", "products", uploadMatch[1]);
    return fs.readFile(uploadPath, (error, image) => {
      if (error) { response.writeHead(404); return response.end("Image not found."); }
      const type = /\.png$/i.test(uploadPath) ? "image/png" : /\.webp$/i.test(uploadPath) ? "image/webp" : "image/jpeg";
      response.writeHead(200, { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
      response.end(image);
    });
  }

  if (pathname === "/api/categories" && method === "GET") {
    const database = readDatabase();
    return sendJson(response, 200, {
      categories: database.categories.filter((category) => !category.deletedAt && !category.suspended).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
  }

  if (pathname === "/api/products" && method === "GET") {
    const database = readDatabase();
    const query = cleanText(url.searchParams.get("q"), 100).toLowerCase();
    const categoryId = url.searchParams.get("category") || "";
    const minPrice = url.searchParams.has("minPrice") ? Number(url.searchParams.get("minPrice")) : null;
    const maxPrice = url.searchParams.has("maxPrice") ? Number(url.searchParams.get("maxPrice")) : null;
    if ((minPrice !== null && (!Number.isFinite(minPrice) || minPrice < 0)) || (maxPrice !== null && (!Number.isFinite(maxPrice) || maxPrice < 0))) return sendError(response, 422, "Enter a valid price range.");
    const sort = url.searchParams.get("sort") || "latest";
    const ordering = {
      "price-asc": (a, b) => a.price - b.price,
      "price-desc": (a, b) => b.price - a.price,
      "name-asc": (a, b) => a.name.localeCompare(b.name),
      "name-desc": (a, b) => b.name.localeCompare(a.name),
      latest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    }[sort];
    if (!ordering) return sendError(response, 422, "Choose a valid sort order.");
    const products = database.products
      .filter((product) => activeProduct(database, product.id) && product.stock > 0)
      .filter((product) => !categoryId || product.categoryId === categoryId)
      .filter((product) => minPrice === null || product.price >= minPrice)
      .filter((product) => maxPrice === null || product.price <= maxPrice)
      .filter((product) => !query || `${product.name} ${product.description} ${product.highlights.join(" ")}`.toLowerCase().includes(query))
      .sort(ordering)
      .map((product) => publicProduct(product, database));
    const { page, limit } = pageInfo(url, 12);
    return sendJson(response, 200, pageResult(products, page, limit));
  }

  if (pathname === "/api/bookings" && method === "POST") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    if (!checkRateLimit(request, response, "booking-request", 8)) return;
    const workerId = cleanText(body.workerId, 80);
    const worker = findWorker(readDatabase(), workerId);
    const customerName = cleanText(body.customerName, 100);
    const phone = cleanText(body.phone, 24);
    const locality = cleanText(body.locality, 100);
    const address = cleanText(body.address, 500);
    const description = cleanText(body.description, 1500);
    const date = cleanText(body.date, 10);
    if (!worker || customerName.length < 2 || !/^\+?[0-9 ()-]{8,20}$/.test(phone) || !locality || address.length < 5 || description.length < 10 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00`)) || date < new Date().toISOString().slice(0, 10)) return sendError(response, 422, "Enter valid contact, address, issue details, worker, and a future service date.");
    const database = readDatabase();
    const booking = { id: createId(), customerId: user.id, customerName, email: user.email, phone, workerId, workerName: worker.name, service: worker.service, locality, address, description, date, status: "Requested", createdAt: currentTime(), updatedAt: currentTime(), deletedAt: null };
    database.bookings.push(booking); writeDatabase(database);
    return sendJson(response, 201, { booking });
  }

  if (pathname === "/api/bookings" && method === "GET") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const bookings = readDatabase().bookings.filter((booking) => booking.customerId === user.id && !booking.deletedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sendJson(response, 200, { bookings });
  }

  const customerBookingMatch = pathname.match(/^\/api\/bookings\/([^/]+)$/);
  if (customerBookingMatch && method === "PATCH") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const database = readDatabase();
    const booking = database.bookings.find((item) => item.id === customerBookingMatch[1] && item.customerId === user.id && !item.deletedAt);
    if (!booking) return sendError(response, 404, "Booking not found.");
    if (booking.status !== "Requested" && booking.status !== "Accepted") return sendError(response, 409, "This booking can no longer be cancelled.");
    booking.status = "Cancelled"; booking.updatedAt = currentTime(); writeDatabase(database);
    return sendJson(response, 200, { booking });
  }

  if (pathname === "/api/favorites/workers" && method === "GET") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const savedUser = readDatabase().users.find((item) => item.id === user.id);
    return sendJson(response, 200, { workerIds: savedUser.favoriteWorkerIds || [] });
  }

  if (pathname === "/api/favorites/workers" && method === "POST") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const workerId = cleanText(body.workerId, 80);
    if (!findWorker(readDatabase(), workerId)) return sendError(response, 404, "Worker not found.");
    const database = readDatabase();
    const savedUser = database.users.find((item) => item.id === user.id);
    savedUser.favoriteWorkerIds ??= [];
    if (!savedUser.favoriteWorkerIds.includes(workerId)) savedUser.favoriteWorkerIds.push(workerId);
    writeDatabase(database);
    return sendJson(response, 200, { workerIds: savedUser.favoriteWorkerIds });
  }

  const workerFavoriteMatch = pathname.match(/^\/api\/favorites\/workers\/([^/]+)$/);
  if (workerFavoriteMatch && method === "DELETE") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const database = readDatabase();
    const savedUser = database.users.find((item) => item.id === user.id);
    savedUser.favoriteWorkerIds = (savedUser.favoriteWorkerIds || []).filter((id) => id !== workerFavoriteMatch[1]);
    writeDatabase(database);
    return sendJson(response, 200, { workerIds: savedUser.favoriteWorkerIds });
  }

  if (pathname === "/api/admin/bookings" && method === "GET") {
    if (!requireUser(request, response, "admin")) return;
    const database = readDatabase();
    const query = cleanText(url.searchParams.get("q"), 100).toLowerCase();
    const rows = database.bookings.filter((booking) => !booking.deletedAt && (!query || `${booking.customerName} ${booking.email} ${booking.phone} ${booking.workerName} ${booking.service} ${booking.locality} ${booking.status}`.toLowerCase().includes(query))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const { page, limit } = pageInfo(url);
    return sendJson(response, 200, pageResult(rows, page, limit));
  }

  const adminBookingMatch = pathname.match(/^\/api\/admin\/bookings\/([^/]+)$/);
  if (adminBookingMatch && method === "PATCH") {
    if (!requireUser(request, response, "admin")) return;
    if (!BOOKING_STATUSES.has(body.status)) return sendError(response, 422, "Choose a valid booking status.");
    const database = readDatabase();
    const booking = database.bookings.find((item) => item.id === adminBookingMatch[1] && !item.deletedAt);
    if (!booking) return sendError(response, 404, "Booking not found.");
    booking.status = body.status; booking.updatedAt = currentTime(); writeDatabase(database);
    return sendJson(response, 200, { booking });
  }

  const productDetailMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
  if (productDetailMatch && method === "GET") {
    const database = readDatabase();
    const product = activeProduct(database, productDetailMatch[1]);
    if (!product || product.stock < 1) return sendError(response, 404, "This product is unavailable.");
    const related = database.products.filter((item) => item.id !== product.id && item.categoryId === product.categoryId && activeProduct(database, item.id) && item.stock > 0).slice(0, 4).map((item) => publicProduct(item, database));
    return sendJson(response, 200, { product: publicProduct(product, database), related });
  }

  if (pathname === "/api/admin/categories" && method === "GET") {
    if (!requireUser(request, response, "admin")) return;
    const database = readDatabase();
    const query = cleanText(url.searchParams.get("q"), 100).toLowerCase();
    const categories = database.categories.filter((category) => !category.deletedAt && (!query || `${category.name} ${category.description}`.toLowerCase().includes(query))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const { page, limit } = pageInfo(url);
    return sendJson(response, 200, pageResult(categories, page, limit));
  }

  if (pathname === "/api/admin/categories" && method === "POST") {
    if (!requireUser(request, response, "admin")) return;
    const name = cleanText(body.name, 80);
    const description = cleanText(body.description, 300);
    if (name.length < 2) return sendError(response, 422, "Category name must have at least 2 characters.");
    const database = readDatabase();
    if (database.categories.some((category) => !category.deletedAt && category.name.toLowerCase() === name.toLowerCase())) return sendError(response, 409, "A category with that name already exists.");
    const category = { id: createId(), name, description, suspended: false, createdAt: currentTime(), updatedAt: currentTime(), deletedAt: null };
    database.categories.push(category);
    writeDatabase(database);
    return sendJson(response, 201, { category });
  }

  const categoryMatch = pathname.match(/^\/api\/admin\/categories\/([^/]+)$/);
  if (categoryMatch && ["PATCH", "DELETE"].includes(method)) {
    if (!requireUser(request, response, "admin")) return;
    const database = readDatabase();
    const category = database.categories.find((item) => item.id === categoryMatch[1] && !item.deletedAt);
    if (!category) return sendError(response, 404, "Category not found.");
    if (method === "DELETE") {
      category.deletedAt = currentTime();
      category.updatedAt = currentTime();
      database.products.filter((product) => product.categoryId === category.id).forEach((product) => { product.published = false; product.updatedAt = currentTime(); });
    } else {
      if (body.suspended !== undefined && typeof body.suspended !== "boolean") return sendError(response, 422, "Category suspension must be true or false.");
      const name = cleanText(body.name ?? category.name, 80);
      if (name.length < 2) return sendError(response, 422, "Category name must have at least 2 characters.");
      if (database.categories.some((item) => item.id !== category.id && !item.deletedAt && item.name.toLowerCase() === name.toLowerCase())) return sendError(response, 409, "A category with that name already exists.");
      category.name = name;
      category.description = cleanText(body.description ?? category.description, 300);
      if (body.suspended !== undefined) category.suspended = body.suspended;
      category.updatedAt = currentTime();
    }
    writeDatabase(database);
    return sendJson(response, 200, { category });
  }

  if (pathname === "/api/admin/products/images" && method === "POST") {
    if (!requireUser(request, response, "admin")) return;
    if (!Array.isArray(body.images) || body.images.length < 1 || body.images.length > 5) return sendError(response, 422, "Upload between 1 and 5 product images.");
    const folder = path.join(__dirname, "uploads", "products");
    fs.mkdirSync(folder, { recursive: true });
    const saved = [];
    for (const image of body.images) {
      const match = typeof image === "string" && image.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) return sendError(response, 422, "Only JPEG, PNG, and WebP images are allowed.");
      const buffer = Buffer.from(match[2], "base64");
      if (!buffer.length || buffer.length > 2 * 1024 * 1024) return sendError(response, 422, "Each resized image must be 2 MB or smaller.");
      const extension = match[1] === "jpeg" ? "jpg" : match[1];
      const filename = `${createId()}.${extension}`;
      fs.writeFileSync(path.join(folder, filename), buffer, { flag: "wx", mode: 0o600 });
      saved.push(`/api/uploads/products/${filename}`);
    }
    return sendJson(response, 201, { images: saved });
  }

  if (pathname === "/api/admin/products" && method === "GET") {
    if (!requireUser(request, response, "admin")) return;
    const database = readDatabase();
    const query = cleanText(url.searchParams.get("q"), 100).toLowerCase();
    const products = database.products.filter((product) => !product.deletedAt && (!query || `${product.name} ${product.description}`.toLowerCase().includes(query))).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((product) => adminProduct(product, database));
    const { page, limit } = pageInfo(url);
    return sendJson(response, 200, pageResult(products, page, limit));
  }

  if (pathname === "/api/admin/products" && method === "POST") {
    if (!requireUser(request, response, "admin")) return;
    const database = readDatabase();
    const name = cleanText(body.name, 120);
    const description = cleanText(body.description, 3000);
    const categoryId = cleanText(body.categoryId, 80);
    const price = Number(body.price);
    const compareAtPrice = body.compareAtPrice === "" || body.compareAtPrice == null ? null : Number(body.compareAtPrice);
    const stock = Number(body.stock);
    const images = Array.isArray(body.images) ? body.images : [];
    if (name.length < 2 || !description || !activeCategory(database, categoryId) || !validPrice(price) || (compareAtPrice !== null && (!validPrice(compareAtPrice) || compareAtPrice < price)) || !Number.isInteger(stock) || stock < 0 || stock > 1000000 || images.length > 5 || (body.published !== undefined && typeof body.published !== "boolean") || (body.blocked !== undefined && typeof body.blocked !== "boolean") || (body.highlights !== undefined && !Array.isArray(body.highlights))) return sendError(response, 422, "Check the product name, description, category, price, stock, and images.");
    if (images.some((image) => !validUploadedImage(image))) return sendError(response, 422, "Product images must be uploaded before saving.");
    const product = { id: createId(), name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), description, price, compareAtPrice, categoryId, stock, published: Boolean(body.published), blocked: Boolean(body.blocked), images, highlights: Array.isArray(body.highlights) ? body.highlights.map((item) => cleanText(item, 120)).filter(Boolean).slice(0, 10) : [], createdAt: currentTime(), updatedAt: currentTime(), deletedAt: null };
    database.products.push(product);
    writeDatabase(database);
    return sendJson(response, 201, { product: adminProduct(product, database) });
  }

  const adminProductMatch = pathname.match(/^\/api\/admin\/products\/([^/]+)$/);
  if (adminProductMatch && ["PATCH", "DELETE"].includes(method)) {
    if (!requireUser(request, response, "admin")) return;
    const database = readDatabase();
    const product = database.products.find((item) => item.id === adminProductMatch[1] && !item.deletedAt);
    if (!product) return sendError(response, 404, "Product not found.");
    if (method === "DELETE") {
      product.deletedAt = currentTime();
      product.published = false;
    } else {
      const next = {
        name: cleanText(body.name ?? product.name, 120),
        description: cleanText(body.description ?? product.description, 3000),
        categoryId: cleanText(body.categoryId ?? product.categoryId, 80),
        price: Number(body.price ?? product.price),
        compareAtPrice: body.compareAtPrice === "" ? null : body.compareAtPrice == null ? product.compareAtPrice : Number(body.compareAtPrice),
        stock: Number(body.stock ?? product.stock),
        images: body.images === undefined ? product.images : body.images,
        highlights: body.highlights === undefined ? product.highlights : Array.isArray(body.highlights) ? body.highlights.map((item) => cleanText(item, 120)).filter(Boolean).slice(0, 10) : null,
      };
      if ((body.published !== undefined && typeof body.published !== "boolean") || (body.blocked !== undefined && typeof body.blocked !== "boolean") || (body.highlights !== undefined && !Array.isArray(body.highlights))) return sendError(response, 422, "Product publication, block status, and highlights must use valid values.");
      if (body.published !== undefined) product.published = body.published;
      if (body.blocked !== undefined) product.blocked = body.blocked;
      if (next.name.length < 2 || !next.description || !activeCategory(database, next.categoryId) || !validPrice(next.price) || (next.compareAtPrice !== null && (!validPrice(next.compareAtPrice) || next.compareAtPrice < next.price)) || !Number.isInteger(next.stock) || next.stock < 0 || next.stock > 1000000 || !Array.isArray(next.images) || next.images.length > 5 || !Array.isArray(next.highlights) || next.images.some((image) => !validUploadedImage(image))) return sendError(response, 422, "Check the product name, description, category, price, stock, and images.");
      Object.assign(product, next, { slug: next.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), updatedAt: currentTime() });
    }
    writeDatabase(database);
    return sendJson(response, 200, { product: adminProduct(product, database) });
  }

  if (pathname === "/api/cart" && method === "GET") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const database = readDatabase();
    const savedUser = database.users.find((item) => item.id === user.id);
    savedUser.cart ??= [];
    const items = savedUser.cart.map((entry) => {
      const product = database.products.find((item) => item.id === entry.productId);
      const available = product && activeProduct(database, product.id) && product.stock > 0;
      const valid = Boolean(available && entry.quantity <= Math.min(product.stock, 10));
      return { productId: entry.productId, quantity: entry.quantity, product: product ? adminProduct(product, database) : null, valid, lineTotal: valid ? Math.round(product.price * entry.quantity * 100) / 100 : 0 };
    });
    return sendJson(response, 200, { items, total: Math.round(items.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100, valid: items.length > 0 && items.every((item) => item.valid) });
  }

  if (pathname === "/api/cart/items" && method === "POST") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const database = readDatabase();
    const product = activeProduct(database, cleanText(body.productId, 80));
    if (!product || product.stock < 1) return sendError(response, 409, "This product is unavailable.");
    const quantity = Number(body.quantity ?? 1);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) return sendError(response, 422, "Quantity must be between 1 and 10.");
    const savedUser = database.users.find((item) => item.id === user.id);
    savedUser.cart ??= [];
    const entry = savedUser.cart.find((item) => item.productId === product.id);
    const nextQuantity = (entry?.quantity || 0) + quantity;
    if (nextQuantity > Math.min(product.stock, 10)) return sendError(response, 409, "Requested quantity exceeds available stock or the 10-item limit.");
    if (entry) entry.quantity = nextQuantity; else savedUser.cart.push({ productId: product.id, quantity });
    savedUser.wishlist = (savedUser.wishlist || []).filter((id) => id !== product.id);
    writeDatabase(database);
    return sendJson(response, 200, { ok: true });
  }

  const cartItemMatch = pathname.match(/^\/api\/cart\/items\/([^/]+)$/);
  if (cartItemMatch && ["PATCH", "DELETE"].includes(method)) {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const database = readDatabase();
    const savedUser = database.users.find((item) => item.id === user.id);
    savedUser.cart ??= [];
    const index = savedUser.cart.findIndex((item) => item.productId === cartItemMatch[1]);
    if (index < 0) return sendError(response, 404, "Cart item not found.");
    if (method === "DELETE") savedUser.cart.splice(index, 1);
    else {
      const product = activeProduct(database, cartItemMatch[1]);
      const quantity = Number(body.quantity);
      if (!product || product.stock < 1) return sendError(response, 409, "This product is unavailable. Remove it from the cart.");
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > Math.min(product.stock, 10)) return sendError(response, 422, "Quantity exceeds available stock or the 10-item limit.");
      savedUser.cart[index].quantity = quantity;
    }
    writeDatabase(database);
    return sendJson(response, 200, { ok: true });
  }

  if (pathname === "/api/checkout/validate" && method === "POST") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const database = readDatabase();
    const savedUser = database.users.find((item) => item.id === user.id);
    const items = (savedUser.cart || []).map((entry) => {
      const product = activeProduct(database, entry.productId);
      const valid = Boolean(product && product.stock >= entry.quantity && entry.quantity <= 10);
      return { productId: entry.productId, quantity: entry.quantity, valid, price: valid ? product.price : null, lineTotal: valid ? Math.round(product.price * entry.quantity * 100) / 100 : 0, reason: valid ? null : "Product unavailable or stock changed." };
    });
    const valid = items.length > 0 && items.every((item) => item.valid);
    return sendJson(response, 200, { valid, items, total: Math.round(items.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100, message: valid ? "Cart stock and prices are current." : "Review unavailable items before checkout." });
  }

  if (pathname === "/api/wishlist" && method === "GET") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const database = readDatabase();
    const savedUser = database.users.find((item) => item.id === user.id);
    const products = (savedUser.wishlist || []).map((id) => activeProduct(database, id)).filter((product) => product && product.stock > 0).map((product) => publicProduct(product, database));
    return sendJson(response, 200, { products });
  }

  if (pathname === "/api/wishlist/items" && method === "POST") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const database = readDatabase();
    const product = activeProduct(database, cleanText(body.productId, 80));
    if (!product || product.stock < 1) return sendError(response, 409, "This product is unavailable.");
    const savedUser = database.users.find((item) => item.id === user.id);
    savedUser.wishlist ??= [];
    if (!savedUser.wishlist.includes(product.id)) savedUser.wishlist.push(product.id);
    writeDatabase(database);
    return sendJson(response, 200, { ok: true });
  }

  const wishlistItemMatch = pathname.match(/^\/api\/wishlist\/items\/([^/]+)$/);
  if (wishlistItemMatch && method === "DELETE") {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const database = readDatabase();
    const savedUser = database.users.find((item) => item.id === user.id);
    savedUser.wishlist = (savedUser.wishlist || []).filter((id) => id !== wishlistItemMatch[1]);
    writeDatabase(database);
    return sendJson(response, 200, { ok: true });
  }

  if (pathname === "/api/me" && method === "GET") {
    const user = requireUser(request, response);

    if (!user) return;

    return sendJson(response, 200, {
      user: getPublicUser(user),
    });
  }

  if (pathname === "/api/worker-profile" && ["GET", "PUT", "DELETE"].includes(method)) {
    const user = requireUser(request, response, "customer");
    if (!user) return;
    const database = readDatabase();
    const savedUser = database.users.find((item) => item.id === user.id);
    if (method === "GET") return sendJson(response, 200, { workerProfile: savedUser.workerProfile || null });
    if (method === "DELETE") { savedUser.workerProfile = null; writeDatabase(database); return sendJson(response, 200, { workerProfile: null }); }
    const profile = { service: cleanText(body.service, 80), title: cleanText(body.title, 120), experience: Number(body.experience), rate: Number(body.rate), area: cleanText(body.area, 120), description: cleanText(body.description, 1500), phone: cleanText(body.phone, 24) };
    if (!WORKER_SERVICES.includes(profile.service) || profile.title.length < 3 || !Number.isInteger(profile.experience) || profile.experience < 0 || profile.experience > 60 || !Number.isFinite(profile.rate) || profile.rate < 0 || profile.rate > 1000000 || profile.area.length < 2 || profile.description.length < 10 || !/^\+?[0-9 ()-]{8,20}$/.test(profile.phone)) return sendError(response, 422, "Enter valid service details, experience, rate, area, phone number, and a description of at least 10 characters.");
    profile.updatedAt = currentTime();
    profile.createdAt = savedUser.workerProfile?.createdAt || currentTime();
    savedUser.workerProfile = profile;
    writeDatabase(database);
    return sendJson(response, 200, { workerProfile: profile });
  }

  if (pathname === "/api/workers" && method === "GET") {
    const database = readDatabase();
    const query = cleanText(url.searchParams.get("q"), 100).toLowerCase();
    const service = cleanText(url.searchParams.get("service"), 80).toLowerCase();
    const ids = cleanText(url.searchParams.get("ids"), 2000).split(",").filter(Boolean);
    const sort = cleanText(url.searchParams.get("sort"), 20);
    const sorters = {
      distance: (x, y) => x.distanceKm - y.distanceKm,
      rating: (x, y) => Number(y.rating || 0) - Number(x.rating || 0),
      rate: (x, y) => x.rate - y.rate,
      experience: (x, y) => y.experience - x.experience,
    };
    const workers = workerDirectory(database)
      .filter((item) => !ids.length || ids.includes(item.id))
      .filter((item) => !service || item.service.toLowerCase() === service)
      .filter((item) => !query || `${item.name} ${item.service} ${item.title} ${item.area} ${item.badge} ${(item.skills || []).join(" ")} ${item.description || ""}`.toLowerCase().includes(query))
      .sort(sorters[sort] || sorters.rating);
    const { page, limit } = pageInfo(url, 12);
    return sendJson(response, 200, pageResult(workers, page, limit));
  }

  const workerDetailMatch = pathname.match(/^\/api\/workers\/([^/]+)$/);
  if (workerDetailMatch && method === "GET") {
    const worker = findWorker(readDatabase(), decodeURIComponent(workerDetailMatch[1]));
    if (!worker) return sendError(response, 404, "Worker not found.");
    return sendJson(response, 200, { worker });
  }

  if (pathname === "/api/auth/google" && method === "POST") {
    if (!checkRateLimit(request, response, "google-signin", 10)) return;
    if (!GOOGLE_CLIENT_ID) return sendError(response, 503, "Google sign-in is not configured. Add GOOGLE_CLIENT_ID to Backend/.env and restart the backend.");
    const credential = typeof body.credential === "string" ? body.credential : "";
    if (!credential || credential.length > 10000) return sendError(response, 422, "Google credential is required.");

    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
      payload = ticket.getPayload();
    } catch {
      return sendError(response, 401, "Google sign-in could not be verified. Please try again.");
    }
    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      return sendError(response, 401, "Use a Google account with a verified email address.");
    }

    const database = readDatabase();
    const email = payload.email.toLowerCase();
    let user = database.users.find((item) => item.googleSub === payload.sub);
    if (!user) {
      user = database.users.find((item) => item.email.toLowerCase() === email);
      if (user?.googleSub && user.googleSub !== payload.sub) return sendError(response, 409, "This email is already linked to another Google account.");
      if (user) {
        user.googleSub = payload.sub;
        user.authProvider ??= "password";
      } else {
        user = {
          id: createId(), role: "customer",
          name: cleanText(payload.name || email.split("@")[0], 100), email,
          phone: "", passwordHash: null, googleSub: payload.sub, authProvider: "google",
          createdAt: currentTime(), blocked: false, avatar: "", address: "", addresses: [], cart: [], wishlist: [], favoriteWorkerIds: [],
        };
        database.users.push(user);
      }
      writeDatabase(database);
    }
    if (user.blocked) return sendError(response, 403, "This account is blocked.");
    const sessionId = createId();
    sessions.set(sessionId, { userId: user.id, expires: Date.now() + 7 * 24 * 60 * 60 * 1000 });
    setSessionCookie(response, sessionId);
    return sendJson(response, 200, { user: getPublicUser(user) });
  }

  if (pathname === "/api/register/request-otp" && method === "POST") {
    if (!checkRateLimit(request, response, "register", 5)) return;

    const email = cleanText(body.email, 254).toLowerCase();
    const password = String(body.password || "");

    if (!isValidEmail(email) || password.length < 10) {
      return sendError(
        response,
        422,
        "Enter a valid email and a password with at least 10 characters."
      );
    }

    const emailExists = readDatabase().users.some(
      (user) => user.email === email
    );

    if (emailExists) {
      return sendError(response, 409, "An account already exists for this email.");
    }

    try { await createOtp(`register:${email}`, email, "registration"); }
    catch (error) { return sendError(response, 503, error.message); }

    return sendJson(response, 200, {
      message: "Verification code created.",
    });
  }

  if (pathname === "/api/register" && method === "POST") {
    if (!checkRateLimit(request, response, "register", 5)) return;

    const name = cleanText(body.name, 100);
    const email = cleanText(body.email, 254).toLowerCase();
    const password = String(body.password || "");

    if (!name || !isValidEmail(email) || password.length < 10) {
      return sendError(response, 422, "Check your name, email, and password.");
    }

    if (!isValidOtp(`register:${email}`, body.otp)) {
      return sendError(response, 422, "The OTP is invalid or expired.");
    }

    const database = readDatabase();

    if (database.users.some((user) => user.email === email)) {
      return sendError(response, 409, "An account already exists for this email.");
    }

    const user = {
      id: createId(),
      role: "customer",
      name,
      email,
      phone: cleanText(body.phone, 24),
      passwordHash: await hashPassword(password),
      createdAt: currentTime(),
      blocked: false,
      avatar: "",
      address: "",
      addresses: [],
      cart: [],
      wishlist: [],
      favoriteWorkerIds: [],
    };

    database.users.push(user);
    writeDatabase(database);
    otps.delete(`register:${email}`);

    const sessionId = createId();

    sessions.set(sessionId, {
      userId: user.id,
      expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });

    setSessionCookie(response, sessionId);

    return sendJson(response, 201, {
      user: getPublicUser(user),
    });
  }

  if (pathname === "/api/login" && method === "POST") {
    if (!checkRateLimit(request, response, "login")) return;

    const email = cleanText(body.email, 254).toLowerCase();
    const password = String(body.password || "");
    const user = readDatabase().users.find((item) => item.email === email);

    if (!user || !(await checkPassword(password, user.passwordHash))) {
      return sendError(response, 401, "Email or password is incorrect.");
    }

    if (user.blocked) {
      return sendError(response, 403, "This account is blocked.");
    }

    const sessionId = createId();

    sessions.set(sessionId, {
      userId: user.id,
      expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });

    setSessionCookie(response, sessionId);

    return sendJson(response, 200, {
      user: getPublicUser(user),
    });
  }

  if (pathname === "/api/logout" && method === "POST") {
    sessions.delete(getCookies(request).sid);

    response.setHeader(
      "Set-Cookie",
      "sid=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"
    );

    return sendJson(response, 200, { ok: true });
  }

  if (pathname === "/api/password/forgot" && method === "POST") {
    if (!checkRateLimit(request, response, "forgot", 5)) return;

    const email = cleanText(body.email, 254).toLowerCase();
    const userExists = readDatabase().users.some(
      (user) => user.email === email
    );

    if (isValidEmail(email) && userExists) {
      try { await createOtp(`reset:${email}`, email, "password reset"); }
      catch (error) {
        console.error("Password reset email failed:", error.message);
        return sendError(response, 503, error.message);
      }
    }

    return sendJson(response, 200, {
      message: "If the account exists, a reset code has been created.",
    });
  }

  if (pathname === "/api/password/reset" && method === "POST") {
    if (!checkRateLimit(request, response, "reset", 5)) return;

    const email = cleanText(body.email, 254).toLowerCase();
    const password = String(body.password || "");

    if (!isValidOtp(`reset:${email}`, body.otp)) {
      return sendError(response, 422, "The OTP is invalid or expired.");
    }

    if (password.length < 10) {
      return sendError(response, 422, "Password must have at least 10 characters.");
    }

    const database = readDatabase();
    const user = database.users.find((item) => item.email === email);

    if (user) {
      user.passwordHash = await hashPassword(password);
      writeDatabase(database);
    }

    otps.delete(`reset:${email}`);

    return sendJson(response, 200, {
      message: "Password reset. Sign in with your new password.",
    });
  }

  if (pathname === "/api/profile" && method === "PATCH") {
    const currentUser = requireUser(request, response, "customer");

    if (!currentUser) return;

    const database = readDatabase();
    const user = database.users.find((item) => item.id === currentUser.id);

    for (const field of ["name", "phone", "address", "avatar"]) {
      if (body[field] !== undefined) {
        user[field] = cleanText(body[field], field === "avatar" ? 500 : 160);
      }
    }

    writeDatabase(database);

    return sendJson(response, 200, {
      user: getPublicUser(user),
    });
  }

  if (
    pathname === "/api/profile/email/request-otp" &&
    method === "POST"
  ) {
    const currentUser = requireUser(request, response, "customer");

    if (!currentUser) return;
    if (!checkRateLimit(request, response, "email-change", 5)) return;

    const email = cleanText(body.email, 254).toLowerCase();

    if (!isValidEmail(email)) {
      return sendError(response, 422, "Enter a valid email address.");
    }

    const emailExists = readDatabase().users.some(
      (user) => user.email === email
    );

    if (emailExists) {
      return sendError(response, 409, "That email is already in use.");
    }

    try { await createOtp(`email:${currentUser.id}:${email}`, email, "email change"); }
    catch (error) { return sendError(response, 503, error.message); }

    return sendJson(response, 200, {
      message: "Verification code created.",
    });
  }

  if (pathname === "/api/profile/email" && method === "PATCH") {
    const currentUser = requireUser(request, response, "customer");

    if (!currentUser) return;

    const email = cleanText(body.email, 254).toLowerCase();
    const otpKey = `email:${currentUser.id}:${email}`;

    if (!isValidOtp(otpKey, body.otp)) {
      return sendError(response, 422, "The OTP is invalid or expired.");
    }

    const database = readDatabase();
    const user = database.users.find((item) => item.id === currentUser.id);

    const emailExists = database.users.some(
      (item) => item.email === email && item.id !== user.id
    );

    if (emailExists) {
      return sendError(response, 409, "That email is already in use.");
    }

    user.email = email;
    writeDatabase(database);
    otps.delete(otpKey);

    return sendJson(response, 200, {
      user: getPublicUser(user),
    });
  }

  if (pathname === "/api/profile/password" && method === "PATCH") {
    const currentUser = requireUser(request, response, "customer");

    if (!currentUser) return;

    const newPassword = String(body.newPassword || "");

    if (newPassword.length < 10) {
      return sendError(response, 422, "Password must have at least 10 characters.");
    }

    const passwordIsCorrect = await checkPassword(
      String(body.currentPassword || ""),
      currentUser.passwordHash
    );

    if (!passwordIsCorrect) {
      return sendError(response, 422, "Current password is incorrect.");
    }

    const database = readDatabase();
    const user = database.users.find((item) => item.id === currentUser.id);

    user.passwordHash = await hashPassword(newPassword);
    writeDatabase(database);

    return sendJson(response, 200, {
      message: "Password updated.",
    });
  }

  if (pathname === "/api/addresses" && method === "POST") {
    const currentUser = requireUser(request, response, "customer");

    if (!currentUser) return;

    const database = readDatabase();
    const user = database.users.find((item) => item.id === currentUser.id);

    const address = {
      id: createId(),
      label: cleanText(body.label, 40) || "Home",
      line1: cleanText(body.line1),
      line2: cleanText(body.line2),
      city: cleanText(body.city, 80),
      region: cleanText(body.region, 80),
      postalCode: cleanText(body.postalCode, 20),
      country: cleanText(body.country, 80),
      phone: cleanText(body.phone, 24),
      isDefault: Boolean(body.isDefault) || user.addresses.length === 0,
    };

    if (
      !address.line1 ||
      !address.city ||
      !address.postalCode ||
      !address.country
    ) {
      return sendError(
        response,
        422,
        "Street, city, postal code, and country are required."
      );
    }

    if (address.isDefault) {
      user.addresses.forEach((item) => {
        item.isDefault = false;
      });
    }

    user.addresses.push(address);
    writeDatabase(database);

    return sendJson(response, 201, {
      addresses: user.addresses,
    });
  }

  const addressMatch = pathname.match(/^\/api\/addresses\/([^/]+)$/);

  if (addressMatch && ["PATCH", "DELETE"].includes(method)) {
    const currentUser = requireUser(request, response, "customer");

    if (!currentUser) return;

    const database = readDatabase();
    const user = database.users.find((item) => item.id === currentUser.id);
    const addressIndex = user.addresses.findIndex(
      (item) => item.id === addressMatch[1]
    );

    if (addressIndex < 0) {
      return sendError(response, 404, "Address not found.");
    }

    if (method === "DELETE") {
      const wasDefault = user.addresses[addressIndex].isDefault;

      user.addresses.splice(addressIndex, 1);

      if (wasDefault && user.addresses[0]) {
        user.addresses[0].isDefault = true;
      }
    } else {
      const editableFields = [
        "label",
        "line1",
        "line2",
        "city",
        "region",
        "postalCode",
        "country",
        "phone",
      ];

      for (const field of editableFields) {
        if (body[field] !== undefined) {
          user.addresses[addressIndex][field] = cleanText(body[field]);
        }
      }

      if (body.isDefault) {
        user.addresses.forEach((item) => {
          item.isDefault = false;
        });

        user.addresses[addressIndex].isDefault = true;
      }
    }

    writeDatabase(database);

    return sendJson(response, 200, {
      addresses: user.addresses,
    });
  }

  if (pathname === "/api/admin/users" && method === "GET") {
    const admin = requireUser(request, response, "admin");

    if (!admin) return;

    const query = (url.searchParams.get("q") || "").trim().toLowerCase();
    const page = Math.max(1, Number(url.searchParams.get("page") || 1));
    const limit = Math.min(
      50,
      Math.max(1, Number(url.searchParams.get("limit") || 10))
    );

    const users = readDatabase().users
      .filter(
        (user) =>
          user.role === "customer" &&
          (!query ||
            `${user.name} ${user.email}`.toLowerCase().includes(query))
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return sendJson(response, 200, {
      users: users
        .slice((page - 1) * limit, page * limit)
        .map(getPublicUser),
      total: users.length,
      active: users.filter((user) => !user.blocked).length,
      blocked: users.filter((user) => user.blocked).length,
      page,
      limit,
      pages: Math.max(1, Math.ceil(users.length / limit)),
    });
  }

  const blockMatch = pathname.match(
    /^\/api\/admin\/users\/([^/]+)\/block$/
  );

  if (blockMatch && method === "PATCH") {
    const admin = requireUser(request, response, "admin");

    if (!admin) return;

    const database = readDatabase();
    const user = database.users.find(
      (item) => item.id === blockMatch[1] && item.role === "customer"
    );

    if (!user) {
      return sendError(response, 404, "User not found.");
    }

    user.blocked = Boolean(body.blocked);
    writeDatabase(database);

    if (user.blocked) {
      for (const [sessionId, session] of sessions) {
        if (session.userId === user.id) {
          sessions.delete(sessionId);
        }
      }
    }

    return sendJson(response, 200, {
      user: getPublicUser(user),
    });
  }

  return sendError(response, 404, "API route not found.");
}

function serveFrontend(request, response, pathname) {
  const distFolder = path.join(ROOT, "Frontend", "dist");
  const relativePath =
    pathname === "/"
      ? "index.html"
      : path.normalize(pathname).replace(/^[/\\]+/, "");

  const filePath = path.join(distFolder, relativePath);

  if (!filePath.startsWith(distFolder)) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  fs.readFile(filePath, (error, contents) => {
    if (error) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }

    const extension = path.extname(filePath);

    const contentTypes = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".png": "image/png",
      ".svg": "image/svg+xml",
    };

    response.writeHead(200, {
      "Content-Type":
        contentTypes[extension] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self' https://accounts.google.com/gsi/client; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    });

    response.end(contents);
  });
}

async function seedAdminAccount() {
  const database = readDatabase();

  if (database.users.length > 0) {
    return;
  }

  const email = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "ChangeMe123!";

  database.users.push({
    id: createId(),
    role: "admin",
    name: "Admin",
    email,
    passwordHash: await hashPassword(password),
    createdAt: currentTime(),
    blocked: false,
    avatar: "",
    address: "",
    addresses: [],
  });

  writeDatabase(database);
  console.log(`Admin account created for ${email}.`);
}

async function handleRequest(request, response) {
  const url = new URL(request.url, "http://localhost");
  const pathname = url.pathname;

  if (pathname.startsWith("/api/")) {
    let body = {};

    if (["POST", "PATCH", "PUT", "DELETE"].includes(request.method)) {
      try {
        body = await readRequestBody(request);
      } catch (error) {
        return sendError(response, 400, error.message);
      }
    }

    return handleApi(request, response, url, body);
  }

  serveFrontend(request, response, pathname);
}

const server = http.createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    console.error(error);

    if (!response.headersSent) {
      sendError(response, 500, "Something went wrong. Please try again.");
    }
  });
});

server.listen(PORT, async () => {
  await seedAdminAccount();
  console.log(`WorkSpot backend is running at http://localhost:${PORT}`);
});
