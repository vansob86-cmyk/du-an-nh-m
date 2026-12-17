"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const multer = require("multer");

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

const PORT = Number(process.env.PORT || 4000);
const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB_NAME = process.env.MAYTRAVEL_DB_NAME || process.env.MONGODB_DB_NAME || "may_travel";
const CORS_ORIGINS = (process.env.CORS_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean);
const FLOWER_UPLOAD_DIR = path.join(__dirname, "uploads");
const PROMOTION_CAMPAIGN = {
  id: "collector-select-10",
  title: "Ưu đãi dành cho collector",
  discountPercent: 10,
  products: [
    { id: "ferrari-296-gtb", discountPercent: 10 },
    { id: "porsche-911-gt3-2022", discountPercent: 10 },
    { id: "lamborghini-revuelto", discountPercent: 10 },
  ],
  terms: [
    "Giảm 10% tự động cho ba mẫu xe có trong chương trình.",
    "Không cần nhập mã; mức giảm áp dụng cho từng sản phẩm ưu đãi trong đơn hàng.",
    "Không cộng dồn với mã hoặc chương trình giảm giá khác.",
  ],
};
const scrypt = promisify(crypto.scrypt);
const app = express();

app.use(cors({ origin: CORS_ORIGINS.length ? CORS_ORIGINS : true }));
app.use("/uploads", express.static(FLOWER_UPLOAD_DIR, { dotfiles: "deny", index: false }));
app.use(express.json({ limit: "100kb" }));

const imageExtensions = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const flowerImageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => {
      fs.mkdir(FLOWER_UPLOAD_DIR, { recursive: true }, (error) => {
        callback(error, FLOWER_UPLOAD_DIR);
      });
    },
    filename: (_req, file, callback) => {
      callback(null, crypto.randomBytes(16).toString("hex") + imageExtensions[file.mimetype]);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!Object.prototype.hasOwnProperty.call(imageExtensions, file.mimetype)) {
      return callback(new Error("Chỉ nhận ảnh JPG, PNG hoặc WebP."));
    }
    callback(null, true);
  },
});

function receiveFlowerImage(req, res, next) {
  flowerImageUpload.single("image")(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      return sendError(res, 413, "Ảnh vượt quá dung lượng tối đa 8 MB.");
    }
    return sendError(res, 400, error.message || "Không thể tải ảnh lên.");
  });
}

const CITIES = [
  { name: "Hà Nội", code: "HAN", type: "Nội địa" },
  { name: "TP. Hồ Chí Minh", code: "SGN", type: "Nội địa" },
  { name: "Đà Nẵng", code: "DAD", type: "Nội địa" },
  { name: "Phú Quốc", code: "PQC", type: "Nội địa" },
  { name: "Nha Trang", code: "CXR", type: "Nội địa" },
  { name: "Cần Thơ", code: "VCA", type: "Nội địa" },
  { name: "Đà Lạt", code: "DLI", type: "Nội địa" },
  { name: "Huế", code: "HUI", type: "Nội địa" },
  { name: "Vinh", code: "VII", type: "Nội địa" },
  { name: "Đồng Hới", code: "VDH", type: "Nội địa" },
  { name: "Thanh Hóa", code: "THD", type: "Nội địa" },
  { name: "Hải Phòng", code: "HPH", type: "Nội địa" },
  { name: "Hạ Long", code: "VDO", type: "Nội địa" },
  { name: "Pleiku", code: "PXU", type: "Nội địa" },
  { name: "Buôn Ma Thuột", code: "BMV", type: "Nội địa" },
  { name: "Quy Nhơn", code: "UIH", type: "Nội địa" },
  { name: "Tuy Hòa", code: "TBB", type: "Nội địa" },
  { name: "Chu Lai", code: "VCL", type: "Nội địa" },
  { name: "Điện Biên", code: "DIN", type: "Nội địa" },
  { name: "Côn Đảo", code: "VCS", type: "Nội địa" },
  { name: "Bangkok", code: "BKK", type: "Quốc tế" },
  { name: "Phuket", code: "HKT", type: "Quốc tế" },
  { name: "Chiang Mai", code: "CNX", type: "Quốc tế" },
  { name: "Singapore", code: "SIN", type: "Quốc tế" },
  { name: "Kuala Lumpur", code: "KUL", type: "Quốc tế" },
  { name: "Jakarta", code: "CGK", type: "Quốc tế" },
  { name: "Bali", code: "DPS", type: "Quốc tế" },
  { name: "Manila", code: "MNL", type: "Quốc tế" },
  { name: "Cebu", code: "CEB", type: "Quốc tế" },
  { name: "Phnom Penh", code: "KTI", type: "Quốc tế" },
  { name: "Siem Reap", code: "SAI", type: "Quốc tế" },
  { name: "Viêng Chăn", code: "VTE", type: "Quốc tế" },
  { name: "Yangon", code: "RGN", type: "Quốc tế" },
  { name: "Hồng Kông", code: "HKG", type: "Quốc tế" },
  { name: "Ma Cao", code: "MFM", type: "Quốc tế" },
  { name: "Đài Bắc", code: "TPE", type: "Quốc tế" },
  { name: "Cao Hùng", code: "KHH", type: "Quốc tế" },
  { name: "Đài Trung", code: "RMQ", type: "Quốc tế" },
  { name: "Seoul", code: "ICN", type: "Quốc tế" },
  { name: "Busan", code: "PUS", type: "Quốc tế" },
  { name: "Jeju", code: "CJU", type: "Quốc tế" },
  { name: "Tokyo (Narita)", code: "NRT", type: "Quốc tế" },
  { name: "Tokyo (Haneda)", code: "HND", type: "Quốc tế" },
  { name: "Osaka", code: "KIX", type: "Quốc tế" },
  { name: "Nagoya", code: "NGO", type: "Quốc tế" },
  { name: "Fukuoka", code: "FUK", type: "Quốc tế" },
  { name: "Hiroshima", code: "HIJ", type: "Quốc tế" },
  { name: "Sapporo", code: "CTS", type: "Quốc tế" },
  { name: "Bắc Kinh", code: "PEK", type: "Quốc tế" },
  { name: "Thượng Hải", code: "PVG", type: "Quốc tế" },
  { name: "Quảng Châu", code: "CAN", type: "Quốc tế" },
  { name: "Thâm Quyến", code: "SZX", type: "Quốc tế" },
  { name: "Thành Đô", code: "TFU", type: "Quốc tế" },
  { name: "Trùng Khánh", code: "CKG", type: "Quốc tế" },
  { name: "Hàng Châu", code: "HGH", type: "Quốc tế" },
  { name: "Hạ Môn", code: "XMN", type: "Quốc tế" },
  { name: "Côn Minh", code: "KMG", type: "Quốc tế" },
  { name: "Nam Ninh", code: "NNG", type: "Quốc tế" },
  { name: "Tây An", code: "XIY", type: "Quốc tế" },
  { name: "Trường Sa", code: "CSX", type: "Quốc tế" },
  { name: "New Delhi", code: "DEL", type: "Quốc tế" },
  { name: "Mumbai", code: "BOM", type: "Quốc tế" },
  { name: "Bengaluru", code: "BLR", type: "Quốc tế" },
  { name: "Hyderabad", code: "HYD", type: "Quốc tế" },
  { name: "Sydney", code: "SYD", type: "Quốc tế" },
  { name: "Melbourne", code: "MEL", type: "Quốc tế" },
  { name: "Brisbane", code: "BNE", type: "Quốc tế" },
  { name: "Perth", code: "PER", type: "Quốc tế" },
  { name: "Adelaide", code: "ADL", type: "Quốc tế" },
  { name: "Almaty", code: "ALA", type: "Quốc tế" },
  { name: "Astana", code: "NQZ", type: "Quốc tế" },
  { name: "Moscow", code: "SVO", type: "Quốc tế" },
  { name: "London", code: "LHR", type: "Quốc tế" },
  { name: "Paris", code: "CDG", type: "Quốc tế" },
  { name: "Frankfurt", code: "FRA", type: "Quốc tế" },
  { name: "Amsterdam", code: "AMS", type: "Quốc tế" },
  { name: "San Francisco", code: "SFO", type: "Quốc tế" },
  { name: "Los Angeles", code: "LAX", type: "Quốc tế" },
  { name: "New York", code: "JFK", type: "Quốc tế" },
  { name: "Dubai", code: "DXB", type: "Quốc tế" },
  { name: "Doha", code: "DOH", type: "Quốc tế" },
];

function makeFlight(id, airline, airlineCode, fromCode, toCode, departure, arrival, duration, priceVnd, color, highlighted) {
  const from = CITIES.find((city) => city.code === fromCode);
  const to = CITIES.find((city) => city.code === toCode);
  return {
    id, airline, airlineCode, from: from.name, fromCode, to: to.name, toCode,
    departure, arrival, duration, stops: "Bay thẳng", priceVnd,
    seatsLeft: 8 + (id.charCodeAt(id.length - 1) % 16),
    baggage: airlineCode === "VN" ? "23 kg" : "7 kg",
    fare: "Phổ thông", color, highlighted,
  };
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours} giờ ${remainder} phút` : `${remainder} phút`;
}

function addMinutesToTime(time, minutes) {
  const [hour, minute] = time.split(":").map(Number);
  const totalMinutes = (hour * 60 + minute + minutes) % (24 * 60);
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
}

function makeSampleFlights(fromCode, toCode) {
  const from = CITIES.find((city) => city.code === fromCode);
  const to = CITIES.find((city) => city.code === toCode);
  if (!from || !to || fromCode === toCode) return [];

  const seed = [...`${fromCode}${toCode}`].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  const domestic = from.type === "Nội địa" && to.type === "Nội địa";
  const durationMinutes = domestic ? 65 + seed % 105 : 115 + seed % 605;
  const baseFare = domestic ? 790000 + (seed % 14) * 90000 : 2800000 + (seed % 25) * 390000;
  const options = [
    { airline: "Vietnam Airlines", airlineCode: "VN", departure: "07:20", price: baseFare + 240000, color: "#1673B8" },
    { airline: "Vietjet Air", airlineCode: "VJ", departure: "15:40", price: baseFare, color: "#E34343" },
  ];

  return options.map((option, index) => ({
    ...makeFlight(
      `sample-${fromCode}-${toCode}-${option.airlineCode}-${101 + index}`,
      option.airline,
      option.airlineCode,
      fromCode,
      toCode,
      option.departure,
      addMinutesToTime(option.departure, durationMinutes),
      formatDuration(durationMinutes),
      option.price,
      option.color,
    ),
    stops: "Chuyến bay mô phỏng",
  }));
}

function sampleFlightForId(id) {
  const match = /^sample-([A-Z]{3})-([A-Z]{3})-(VN|VJ)-(10[12])$/i.exec(id || "");
  if (!match) return null;
  return makeSampleFlights(match[1].toUpperCase(), match[2].toUpperCase())
    .find((flight) => flight.id.toLowerCase() === id.toLowerCase()) || null;
}

const DEMO_FLIGHTS = [
  makeFlight("vn201", "Vietnam Airlines", "VN", "HAN", "SGN", "06:00", "08:10", "2 giờ 10 phút", 1689000, "#1673B8", "Giá tốt"),
  makeFlight("vj135", "Vietjet Air", "VJ", "HAN", "SGN", "07:35", "09:45", "2 giờ 10 phút", 1249000, "#E34343"),
  makeFlight("qv301", "Vietravel Airlines", "VU", "HAN", "SGN", "10:20", "12:30", "2 giờ 10 phút", 1399000, "#E9A927"),
  makeFlight("vn213", "Vietnam Airlines", "VN", "HAN", "SGN", "13:40", "15:50", "2 giờ 10 phút", 1729000, "#1673B8"),
  makeFlight("vj157", "Vietjet Air", "VJ", "HAN", "SGN", "17:15", "19:25", "2 giờ 10 phút", 1459000, "#E34343", "Còn 4 vé"),
  makeFlight("vj136", "Vietjet Air", "VJ", "SGN", "HAN", "06:20", "08:30", "2 giờ 10 phút", 1219000, "#E34343", "Giá tốt"),
  makeFlight("vn202", "Vietnam Airlines", "VN", "SGN", "HAN", "09:15", "11:25", "2 giờ 10 phút", 1659000, "#1673B8"),
  makeFlight("qv302", "Vietravel Airlines", "VU", "SGN", "HAN", "15:30", "17:40", "2 giờ 10 phút", 1389000, "#E9A927"),
  makeFlight("vn161", "Vietnam Airlines", "VN", "HAN", "DAD", "07:10", "08:30", "1 giờ 20 phút", 1159000, "#1673B8", "Giá tốt"),
  makeFlight("vj503", "Vietjet Air", "VJ", "HAN", "DAD", "14:25", "15:45", "1 giờ 20 phút", 929000, "#E34343"),
  makeFlight("vj504", "Vietjet Air", "VJ", "DAD", "HAN", "10:10", "11:30", "1 giờ 20 phút", 899000, "#E34343"),
  makeFlight("vn162", "Vietnam Airlines", "VN", "DAD", "HAN", "18:40", "20:00", "1 giờ 20 phút", 1109000, "#1673B8"),
  makeFlight("vj622", "Vietjet Air", "VJ", "SGN", "DAD", "08:05", "09:25", "1 giờ 20 phút", 849000, "#E34343", "Giá tốt"),
  makeFlight("vn131", "Vietnam Airlines", "VN", "SGN", "DAD", "16:15", "17:35", "1 giờ 20 phút", 1229000, "#1673B8"),
  makeFlight("vj623", "Vietjet Air", "VJ", "DAD", "SGN", "12:50", "14:10", "1 giờ 20 phút", 899000, "#E34343"),
  makeFlight("vn178", "Vietnam Airlines", "VN", "SGN", "PQC", "09:30", "10:30", "1 giờ", 1019000, "#1673B8", "Giá tốt"),
  makeFlight("vj487", "Vietjet Air", "VJ", "PQC", "SGN", "17:00", "18:00", "1 giờ", 979000, "#E34343"),
  makeFlight("vn191", "Vietnam Airlines", "VN", "HAN", "CXR", "08:20", "10:15", "1 giờ 55 phút", 1529000, "#1673B8"),
  makeFlight("vj192", "Vietjet Air", "VJ", "CXR", "HAN", "13:35", "15:30", "1 giờ 55 phút", 1319000, "#E34343", "Giá tốt"),
];

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, default: "", trim: true, maxlength: 30 },
  avatarUrl: { type: String, default: "" },
  passwordSalt: { type: String, required: true, select: false },
  passwordHash: { type: String, required: true, select: false },
}, { timestamps: true });

const sessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  role: { type: String, enum: ["customer", "admin"], default: "customer" },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

const bookingSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  bookingCode: { type: String, required: true, unique: true },
  flight: { type: mongoose.Schema.Types.Mixed, required: true },
  returnFlight: { type: mongoose.Schema.Types.Mixed, default: null },
  travelDate: { type: String, required: true },
  returnDate: { type: String, default: "" },
  passengerCount: { type: Number, required: true, min: 1, max: 9 },
  passengerNames: [{ type: String, required: true, trim: true, maxlength: 100 }],
  cabin: { type: String, enum: ["Phổ thông", "Thương gia"], default: "Phổ thông" },
  passengerEmail: { type: String, required: true, lowercase: true, trim: true, maxlength: 160 },
  passengerPhone: { type: String, required: true, trim: true, maxlength: 30 },
  paymentMethod: { type: String, enum: ["card", "transfer"], required: true },
  totalVnd: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["demo_only"], default: "demo_only" },
}, { timestamps: true });

const flowerSchema = new mongoose.Schema({}, { strict: false, collection: "flowers" });
const ORDER_FULFILLMENT_STATUSES = ["processing", "shipping", "delivered", "cancelled"];
const flowerReviewSchema = new mongoose.Schema({
  flowerId: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, required: true, trim: true, maxlength: 1000 },
  imageUrl: { type: String, default: "", maxlength: 64 },
}, { timestamps: true, collection: "flower_reviews" });
flowerReviewSchema.index({ flowerId: 1, userId: 1 }, { unique: true });
const cartSchema = new mongoose.Schema({
  cartId: { type: String, required: true, unique: true },
  items: [{
    _id: false,
    flowerId: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, max: 99 },
  }],
}, { timestamps: true, collection: "carts" });
const flowerOrderSchema = new mongoose.Schema({
  orderCode: { type: String, required: true, unique: true },
  cartId: { type: String, required: true, index: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  customerName: { type: String, default: "" },
  customerEmail: { type: String, default: "" },
  customerPhone: { type: String, default: "" },
  shippingAddress: { type: String, default: "" },
  items: [{
    _id: false,
    flowerId: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, default: "" },
    note: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    price: { type: Number, required: true, min: 1 },
    originalPrice: { type: Number, required: true, min: 1 },
    discountPercent: { type: Number, required: true, min: 0, max: 100 },
    quantity: { type: Number, required: true, min: 1, max: 99 },
    lineTotal: { type: Number, required: true, min: 1 },
  }],
  subtotalVnd: { type: Number, required: true, min: 1 },
  discountVnd: { type: Number, required: true, min: 0 },
  totalVnd: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ["demo_paid"], default: "demo_paid" },
  fulfillmentStatus: {
    type: String,
    enum: ORDER_FULFILLMENT_STATUSES,
    default: "processing",
  },
  paymentMethod: { type: String, enum: ["demo"], default: "demo" },
}, { timestamps: true, collection: "flower_orders" });
const User = mongoose.model("User", userSchema);
const Session = mongoose.model("Session", sessionSchema);
const TicketBooking = mongoose.model("TicketBooking", bookingSchema);
const Flower = mongoose.model("Flower", flowerSchema);
const FlowerReview = mongoose.model("FlowerReview", flowerReviewSchema);
const Cart = mongoose.model("Cart", cartSchema);
const FlowerOrder = mongoose.model("FlowerOrder", flowerOrderSchema);

function sendError(res, status, message) {
  return res.status(status).json({ error: message });
}

function safeEqual(left, right) {
  const a = Buffer.isBuffer(left) ? left : Buffer.from(String(left));
  const b = Buffer.isBuffer(right) ? right : Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    avatarUrl: user.avatarUrl || "",
    role: "customer",
  };
}

function passwordDigest(password, salt) {
  return scrypt(password, salt, 64);
}

async function issueSession(user, role = "customer") {
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await Session.create({
    userId: user?._id ?? null,
    role,
    tokenHash,
    expiresAt,
  });
  return token;
}

async function requireAuth(req, res, next) {
  try {
    const authorization = req.get("authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return sendError(res, 401, "Vui lòng đăng nhập để tiếp tục.");

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const session = await Session.findOne({ tokenHash, expiresAt: { $gt: new Date() } });
    if (!session) return sendError(res, 401, "Phiên đăng nhập đã hết hạn.");
    req.userRole = session.role || "customer";
    req.sessionTokenHash = tokenHash;
    if (req.userRole === "admin") {
      req.user = null;
      return next();
    }

    const user = await User.findById(session.userId);
    if (!user) return sendError(res, 401, "Tài khoản không còn tồn tại.");
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(req, res, next) {
  if (req.userRole !== "admin") {
    return sendError(res, 403, "Chỉ tài khoản admin mới được quản lý sản phẩm.");
  }
  next();
}

function requireCustomer(req, res, next) {
  if (req.userRole !== "customer") {
    return sendError(res, 403, "Chức năng này chỉ dành cho tài khoản khách hàng.");
  }
  next();
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validCartId(value) {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function getVietnamDayRange(now = new Date()) {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const dateValues = Object.fromEntries(dateParts.map((part) => [part.type, part.value]));
  const date = `${dateValues.year}-${dateValues.month}-${dateValues.day}`;
  const start = new Date(`${date}T00:00:00+07:00`);
  return {
    date,
    start,
    end: new Date(start.getTime() + 24 * 60 * 60 * 1000),
  };
}

function flowerIdQuery(flowerId) {
  const conditions = [{ id: flowerId }];
  if (mongoose.isValidObjectId(flowerId)) conditions.push({ _id: flowerId });
  return { $or: conditions };
}

function serializeFlower(flower) {
  const flowerId = String(flower.id ?? flower._id);
  const promotionProduct = PROMOTION_CAMPAIGN.products.find((product) => product.id === flowerId);
  const originalPrice = Number(flower.price);
  if (!Number.isSafeInteger(originalPrice) || originalPrice <= 0) return flower;

  return {
    ...flower,
    originalPrice,
    salePrice: promotionProduct
      ? Math.round(originalPrice * (100 - promotionProduct.discountPercent) / 100)
      : null,
    discountPercent: promotionProduct?.discountPercent ?? null,
    promotionId: promotionProduct ? PROMOTION_CAMPAIGN.id : null,
    promotionTitle: promotionProduct ? PROMOTION_CAMPAIGN.title : null,
  };
}

function getFlowerFinalPrice(flower) {
  return Number.isSafeInteger(flower.salePrice) && flower.salePrice < Number(flower.price)
    ? flower.salePrice
    : Number(flower.price);
}

async function serializeCart(cart) {
  const items = cart?.items || [];
  const flowerIds = [...new Set(items.map((item) => item.flowerId))];
  if (!flowerIds.length) {
    return { items: [], totalItems: 0, subtotalVnd: 0, discountVnd: 0, totalVnd: 0 };
  }

  const objectIds = flowerIds.filter((id) => mongoose.isValidObjectId(id));
  const conditions = [{ id: { $in: flowerIds } }];
  if (objectIds.length) conditions.push({ _id: { $in: objectIds } });
  const flowers = await Flower.find({ $or: conditions }).lean();
  const flowersById = new Map(
    flowers.map((flower) => [String(flower.id ?? flower._id), flower]),
  );
  const cartItems = items.flatMap((item) => {
    const flower = flowersById.get(item.flowerId);
    return flower
      ? [{ flowerId: item.flowerId, quantity: item.quantity, flower: serializeFlower(flower) }]
      : [];
  });
  const subtotalVnd = cartItems.reduce(
    (total, item) => total + (Number(item.flower.price) || 0) * item.quantity,
    0,
  );
  const totalVnd = cartItems.reduce(
    (total, item) => total + getFlowerFinalPrice(item.flower) * item.quantity,
    0,
  );

  return {
    items: cartItems,
    totalItems: cartItems.reduce((total, item) => total + item.quantity, 0),
    subtotalVnd,
    discountVnd: subtotalVnd - totalVnd,
    totalVnd,
  };
}

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "may-travel-api" }));

app.post("/api/auth/register", async (req, res, next) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const phone = typeof req.body.phone === "string" ? req.body.phone.trim() : "";

    if (name.length < 2 || name.length > 80) return sendError(res, 400, "Tên cần có từ 2 đến 80 ký tự.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendError(res, 400, "Email không hợp lệ.");
    if (password.length < 8 || Buffer.byteLength(password, "utf8") > 128) return sendError(res, 400, "Mật khẩu cần có ít nhất 8 ký tự và tối đa 128 byte.");
    if (phone && !/^\+[1-9]\d{7,14}$/.test(phone)) return sendError(res, 400, "Số điện thoại cần theo định dạng quốc tế, ví dụ +84901234567.");

    const salt = crypto.randomBytes(16);
    const passwordHash = await passwordDigest(password, salt);
    const user = await User.create({ name, email, phone, passwordSalt: salt.toString("hex"), passwordHash: passwordHash.toString("hex") });
    const token = await issueSession(user);
    res.status(201).json({ token, user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return sendError(res, 409, "Email này đã được đăng ký.");
    next(error);
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const user = await User.findOne({ email }).select("+passwordSalt +passwordHash");
    if (!user) return sendError(res, 401, "Email hoặc mật khẩu không đúng.");

    const candidate = await passwordDigest(password, Buffer.from(user.passwordSalt, "hex"));
    if (!safeEqual(candidate, Buffer.from(user.passwordHash, "hex"))) return sendError(res, 401, "Email hoặc mật khẩu không đúng.");
    const token = await issueSession(user);
    res.json({ token, user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/admin-login", async (req, res, next) => {
  try {
    const adminKey = typeof req.body.adminKey === "string" ? req.body.adminKey : "";
    if (!process.env.ADMIN_API_KEY) {
      return sendError(res, 503, "Đăng nhập admin chưa được cấu hình trên backend.");
    }
    if (!adminKey || !safeEqual(adminKey, process.env.ADMIN_API_KEY)) {
      return sendError(res, 401, "Mã admin không chính xác.");
    }

    const token = await issueSession(null, "admin");
    res.json({
      token,
      user: { id: "admin", name: "Quản trị viên", email: "", role: "admin" },
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  if (req.userRole === "admin") {
    return res.json({
      user: { id: "admin", name: "Quản trị viên", email: "", role: "admin" },
    });
  }
  res.json({ user: publicUser(req.user) });
});

app.patch("/api/auth/profile", requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const currentPassword = typeof req.body.currentPassword === "string"
      ? req.body.currentPassword
      : "";
    const hasEmail = Object.prototype.hasOwnProperty.call(req.body, "email");
    const hasNewPassword = Object.prototype.hasOwnProperty.call(req.body, "newPassword");
    const email = hasEmail && typeof req.body.email === "string"
      ? req.body.email.trim().toLowerCase()
      : undefined;
    const newPassword = hasNewPassword && typeof req.body.newPassword === "string"
      ? req.body.newPassword
      : undefined;

    if (!currentPassword || Buffer.byteLength(currentPassword, "utf8") > 128) {
      return sendError(res, 400, "Vui lòng nhập mật khẩu hiện tại hợp lệ.");
    }
    if (hasEmail && (email === undefined || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return sendError(res, 400, "Email không hợp lệ.");
    }
    if (hasNewPassword && (newPassword === undefined || newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 128)) {
      return sendError(res, 400, "Mật khẩu mới cần có ít nhất 8 ký tự và tối đa 128 byte.");
    }
    if (!hasEmail && !hasNewPassword) {
      return sendError(res, 400, "Hãy cung cấp email mới hoặc mật khẩu mới.");
    }

    const user = await User.findById(req.user._id).select("+passwordSalt +passwordHash");
    if (!user) return sendError(res, 401, "Tài khoản không còn tồn tại.");

    const currentPasswordHash = await passwordDigest(
      currentPassword,
      Buffer.from(user.passwordSalt, "hex"),
    );
    if (!safeEqual(currentPasswordHash, Buffer.from(user.passwordHash, "hex"))) {
      return sendError(res, 401, "Mật khẩu hiện tại không đúng.");
    }

    if (hasEmail) user.email = email;
    if (hasNewPassword) {
      const salt = crypto.randomBytes(16);
      const passwordHash = await passwordDigest(newPassword, salt);
      user.passwordSalt = salt.toString("hex");
      user.passwordHash = passwordHash.toString("hex");
    }
    await user.save();

    if (hasNewPassword) {
      await Session.deleteMany({
        userId: user._id,
        tokenHash: { $ne: req.sessionTokenHash },
      });
    }

    res.json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return sendError(res, 409, "Email này đã được tài khoản khác sử dụng.");
    next(error);
  }
});

app.post("/api/auth/profile/avatar", requireAuth, requireCustomer, receiveFlowerImage, async (req, res, next) => {
  try {
    if (!req.file) return sendError(res, 400, "Vui lòng chọn ảnh đại diện.");

    req.user.avatarUrl = `/uploads/${req.file.filename}`;
    await req.user.save();
    res.status(201).json({ user: publicUser(req.user) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/logout", requireAuth, async (req, res, next) => {
  try {
    await Session.deleteOne({ tokenHash: req.sessionTokenHash });
    res.sendStatus(204);
  } catch (error) {
    next(error);
  }
});

app.get("/api/flowers", async (_req, res, next) => {
  try {
    const flowers = await Flower.find().sort({ _id: 1 }).lean();
    res.set("Cache-Control", "no-store");
    res.json(flowers.map(serializeFlower));
  } catch (error) {
    next(error);
  }
});

app.get("/api/promotions", async (_req, res, next) => {
  try {
    const productIds = PROMOTION_CAMPAIGN.products.map((product) => product.id);
    const flowers = await Flower.find({ id: { $in: productIds } }).lean();
    const flowersById = new Map(
      flowers.map((flower) => [String(flower.id ?? flower._id), flower]),
    );
    res.set("Cache-Control", "no-store");
    res.json({
      promotion: {
        id: PROMOTION_CAMPAIGN.id,
        title: PROMOTION_CAMPAIGN.title,
        discountPercent: PROMOTION_CAMPAIGN.discountPercent,
        terms: PROMOTION_CAMPAIGN.terms,
      },
      products: productIds.flatMap((id) => {
        const flower = flowersById.get(id);
        return flower ? [serializeFlower(flower)] : [];
      }),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/flowers/:flowerId/reviews", async (req, res, next) => {
  try {
    const flowerId = req.params.flowerId.trim();
    const flower = await Flower.findOne(flowerIdQuery(flowerId)).select("_id").lean();
    if (!flower) return sendError(res, 404, "Không tìm thấy sản phẩm.");

    const reviews = await FlowerReview.find({ flowerId })
      .sort({ createdAt: -1 })
      .populate("userId", "name")
      .lean();
    res.set("Cache-Control", "no-store");
    res.json(reviews.map((review) => ({
      id: String(review._id),
      flowerId: review.flowerId,
      userId: String(review.userId?._id ?? review.userId),
      userName: review.userId?.name ?? "Khách hàng",
      rating: review.rating,
      comment: review.comment,
      imageUrl: review.imageUrl ?? "",
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    })));
  } catch (error) {
    next(error);
  }
});

app.put("/api/flowers/:flowerId/reviews", requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const flowerId = req.params.flowerId.trim();
    const rating = req.body?.rating;
    const comment = typeof req.body?.comment === "string" ? req.body.comment.trim() : "";
    const imageUrl = typeof req.body?.imageUrl === "string" ? req.body.imageUrl.trim() : "";

    if (!flowerId || flowerId.length > 120) {
      return sendError(res, 400, "Mã sản phẩm không hợp lệ.");
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return sendError(res, 400, "Đánh giá sao phải là số nguyên từ 1 đến 5.");
    }
    if (!comment || comment.length > 1000) {
      return sendError(res, 400, "Nội dung đánh giá cần có từ 1 đến 1000 ký tự.");
    }
    if (imageUrl && !/^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/i.test(imageUrl)) {
      return sendError(res, 400, "Đường dẫn ảnh đánh giá không hợp lệ.");
    }

    const flower = await Flower.findOne(flowerIdQuery(flowerId)).select("_id").lean();
    if (!flower) return sendError(res, 404, "Không tìm thấy sản phẩm.");

    const review = await FlowerReview.findOneAndUpdate(
      { flowerId, userId: req.user._id },
      {
        $set: { rating, comment, imageUrl },
        $setOnInsert: { flowerId, userId: req.user._id },
      },
      { new: true, upsert: true, runValidators: true },
    ).populate("userId", "name");

    res.json({
      review: {
        id: String(review._id),
        flowerId: review.flowerId,
        userId: String(review.userId._id),
        userName: review.userId.name,
        rating: review.rating,
        comment: review.comment,
        imageUrl: review.imageUrl ?? "",
        createdAt: review.createdAt,
        updatedAt: review.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/flowers/reviews/images", requireAuth, requireCustomer, receiveFlowerImage, (req, res) => {
  if (!req.file) return sendError(res, 400, "Vui lòng chọn ảnh minh họa.");
  res.status(201).json({ imageUrl: `/uploads/${req.file.filename}` });
});

app.delete("/api/flowers/:flowerId/reviews", requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const flowerId = req.params.flowerId.trim();
    if (!flowerId || flowerId.length > 120) {
      return sendError(res, 400, "Mã sản phẩm không hợp lệ.");
    }

    const result = await FlowerReview.deleteOne({
      flowerId,
      userId: req.user._id,
    });
    if (!result.deletedCount) {
      return sendError(res, 404, "Không tìm thấy bài đánh giá của bạn.");
    }
    res.sendStatus(204);
  } catch (error) {
    next(error);
  }
});

app.post("/api/flowers/images", requireAuth, requireAdmin, receiveFlowerImage, (req, res) => {
  if (!req.file) return sendError(res, 400, "Vui lòng chọn ảnh để tải lên.");
  res.status(201).json({ imageUrl: `/uploads/${req.file.filename}` });
});

app.post("/api/flowers", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const category = typeof req.body.category === "string" ? req.body.category.trim() : "";
    const note = typeof req.body.note === "string" ? req.body.note.trim() : "";
    const imageUrl = typeof req.body.imageUrl === "string" ? req.body.imageUrl.trim() : "";
    const isStoredUpload = /^\/uploads\/[a-f0-9]{32}\.(?:jpg|png|webp)$/i.test(imageUrl);
    const isExternalImageUrl = /^https?:\/\/\S+$/i.test(imageUrl);
    const price = req.body.price;

    if (name.length < 2 || name.length > 120) {
      return sendError(res, 400, "Tên hoa cần có từ 2 đến 120 ký tự.");
    }
    if (!category || category.length > 60) {
      return sendError(res, 400, "Danh mục cần có từ 1 đến 60 ký tự.");
    }
    if (typeof price !== "number" || !Number.isSafeInteger(price) || price <= 0) {
      return sendError(res, 400, "Giá hoa phải là số nguyên dương hợp lệ.");
    }
    if (note.length > 500) {
      return sendError(res, 400, "Mô tả không được dài quá 500 ký tự.");
    }
    if (
      imageUrl.length > 2000 ||
      (imageUrl && !isStoredUpload && !isExternalImageUrl)
    ) {
      return sendError(res, 400, "Đường dẫn ảnh phải là URL bắt đầu bằng http:// hoặc https://.");
    }

    const flower = await Flower.create({
      name,
      price,
      category,
      categoryLabel: category,
      note,
      ...(imageUrl ? { imageUrl } : {}),
    });
    res.status(201).json(flower.toObject());
  } catch (error) {
    next(error);
  }
});

app.put("/api/flowers/:flowerId", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const category = typeof req.body.category === "string" ? req.body.category.trim() : "";
    const note = typeof req.body.note === "string" ? req.body.note.trim() : "";
    const hasImageUrl = Object.prototype.hasOwnProperty.call(req.body, "imageUrl");
    const imageUrl = typeof req.body.imageUrl === "string" ? req.body.imageUrl.trim() : "";
    const isStoredUpload = /^\/uploads\/[a-f0-9]{32}\.(?:jpg|png|webp)$/i.test(imageUrl);
    const isExternalImageUrl = /^https?:\/\/\S+$/i.test(imageUrl);
    const price = req.body.price;

    if (name.length < 2 || name.length > 120) {
      return sendError(res, 400, "Tên hoa cần có từ 2 đến 120 ký tự.");
    }
    if (!category || category.length > 60) {
      return sendError(res, 400, "Danh mục cần có từ 1 đến 60 ký tự.");
    }
    if (typeof price !== "number" || !Number.isSafeInteger(price) || price <= 0) {
      return sendError(res, 400, "Giá hoa phải là số nguyên dương hợp lệ.");
    }
    if (note.length > 500) {
      return sendError(res, 400, "Mô tả không được dài quá 500 ký tự.");
    }
    if (hasImageUrl && (imageUrl.length > 2000 || (imageUrl && !isStoredUpload && !isExternalImageUrl))) {
      return sendError(res, 400, "Đường dẫn ảnh phải là URL bắt đầu bằng http:// hoặc https://.");
    }

    const update = {
      $set: { name, price, category, categoryLabel: category, note },
    };
    if (hasImageUrl) {
      if (imageUrl) {
        update.$set.imageUrl = imageUrl;
      } else {
        update.$unset = { imageUrl: 1 };
      }
    }
    const flower = await Flower.findOneAndUpdate(
      flowerIdQuery(req.params.flowerId),
      update,
      { new: true, runValidators: true },
    );
    if (!flower) return sendError(res, 404, "Không tìm thấy sản phẩm hoa.");
    res.json(flower.toObject());
  } catch (error) {
    next(error);
  }
});

app.delete("/api/flowers/:flowerId", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const flower = await Flower.findOneAndDelete(flowerIdQuery(req.params.flowerId));
    if (!flower) return sendError(res, 404, "Không tìm thấy sản phẩm hoa.");
    res.json({ id: String(flower.id ?? flower._id), deleted: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/admin/dashboard", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { date, start, end } = getVietnamDayRange();
    const [todayRows, statusRows] = await Promise.all([
      FlowerOrder.aggregate([
        { $match: { createdAt: { $gte: start, $lt: end } } },
        {
          $group: {
            _id: null,
            ordersToday: { $sum: 1 },
            revenueTodayVnd: {
              $sum: {
                $cond: [
                  { $eq: [{ $ifNull: ["$fulfillmentStatus", "processing"] }, "cancelled"] },
                  0,
                  { $ifNull: ["$totalVnd", 0] },
                ],
              },
            },
            customerIds: { $addToSet: "$customerId" },
          },
        },
      ]),
      FlowerOrder.aggregate([
        {
          $group: {
            _id: { $ifNull: ["$fulfillmentStatus", "processing"] },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const today = todayRows[0] ?? {};
    const statusCounts = Object.fromEntries(
      ORDER_FULFILLMENT_STATUSES.map((status) => [status, 0]),
    );
    for (const row of statusRows) {
      if (Object.prototype.hasOwnProperty.call(statusCounts, row._id)) {
        statusCounts[row._id] = row.count;
      }
    }

    res.set("Cache-Control", "no-store");
    res.json({
      date,
      timeZone: "Asia/Ho_Chi_Minh",
      metrics: {
        ordersToday: today.ordersToday ?? 0,
        revenueTodayVnd: today.revenueTodayVnd ?? 0,
        customersToday: (today.customerIds ?? []).filter(Boolean).length,
      },
      statusCounts,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/admin/orders", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const orders = await FlowerOrder.find()
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.set("Cache-Control", "no-store");
    res.json({
      orders: orders.map((order) => ({
        id: String(order._id),
        orderCode: order.orderCode,
        items: (order.items ?? []).map((item) => ({
          name: item.name,
          quantity: item.quantity,
        })),
        totalVnd: order.totalVnd,
        status: order.status,
        fulfillmentStatus: ORDER_FULFILLMENT_STATUSES.includes(order.fulfillmentStatus)
          ? order.fulfillmentStatus
          : "processing",
        customerName: order.customerName ?? "",
        customerEmail: order.customerEmail ?? "",
        customerPhone: order.customerPhone ?? "",
        shippingAddress: order.shippingAddress ?? "",
        createdAt: order.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/orders", requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const orders = await FlowerOrder.find({ customerId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .select("orderCode items subtotalVnd discountVnd totalVnd status fulfillmentStatus createdAt")
      .lean();

    res.set("Cache-Control", "no-store");
    res.json({
      orders: orders.map((order) => ({
        id: String(order._id),
        orderCode: order.orderCode,
        items: (order.items ?? []).map((item) => ({
          flowerId: item.flowerId,
          name: item.name,
          imageUrl: item.imageUrl ?? "",
          price: item.price,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
        })),
        subtotalVnd: order.subtotalVnd,
        discountVnd: order.discountVnd,
        totalVnd: order.totalVnd,
        status: order.status,
        fulfillmentStatus: ORDER_FULFILLMENT_STATUSES.includes(order.fulfillmentStatus)
          ? order.fulfillmentStatus
          : "processing",
        createdAt: order.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/orders/:orderId/reorder", requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const cartId = typeof req.body?.cartId === "string" ? req.body.cartId.trim() : "";
    if (!mongoose.isValidObjectId(orderId)) return sendError(res, 400, "Mã đơn hàng không hợp lệ.");
    if (!validCartId(cartId)) return sendError(res, 400, "Mã giỏ hàng không hợp lệ.");

    const order = await FlowerOrder.findOne({ _id: orderId, customerId: req.user._id }).lean();
    if (!order) return sendError(res, 404, "Không tìm thấy đơn hàng trong tài khoản.");
    if (!Array.isArray(order.items) || order.items.length === 0) {
      return sendError(res, 409, "Đơn hàng không có sản phẩm để mua lại.");
    }

    const flowerIds = [...new Set(order.items.map((item) => item.flowerId))];
    const objectIds = flowerIds.filter((id) => mongoose.isValidObjectId(id));
    const conditions = [{ id: { $in: flowerIds } }];
    if (objectIds.length) conditions.push({ _id: { $in: objectIds } });
    const availableFlowers = await Flower.find({ $or: conditions }).select("id _id").lean();
    const availableIds = new Set(
      availableFlowers.map((flower) => String(flower.id ?? flower._id)),
    );
    if (flowerIds.some((id) => !availableIds.has(id))) {
      return sendError(res, 409, "Một số mẫu xe trong đơn hàng đã ngừng bán.");
    }

    let cart = await Cart.findOne({ cartId });
    if (!cart) {
      try {
        cart = await Cart.create({ cartId, items: [] });
      } catch (error) {
        if (error.code !== 11000) throw error;
        cart = await Cart.findOne({ cartId });
        if (!cart) throw error;
      }
    }

    const quantities = new Map(
      cart.items.map((item) => [item.flowerId, item.quantity]),
    );
    for (const item of order.items) {
      const quantity = (quantities.get(item.flowerId) ?? 0) + item.quantity;
      if (quantity > 99) {
        return sendError(res, 400, "Mỗi mẫu xe trong giỏ chỉ được có tối đa 99 chiếc.");
      }
      quantities.set(item.flowerId, quantity);
    }

    cart.items = [...quantities].map(([flowerId, quantity]) => ({ flowerId, quantity }));
    await cart.save();
    res.status(201).json({ cart: await serializeCart(cart) });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/admin/orders/:orderId/status", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const status = req.body?.status;
    if (!mongoose.isValidObjectId(orderId)) {
      return sendError(res, 400, "Mã đơn hàng không hợp lệ.");
    }
    if (!ORDER_FULFILLMENT_STATUSES.includes(status)) {
      return sendError(res, 400, "Trạng thái giao hàng không hợp lệ.");
    }

    const order = await FlowerOrder.findByIdAndUpdate(
      orderId,
      { $set: { fulfillmentStatus: status } },
      { new: true, runValidators: true },
    ).lean();
    if (!order) return sendError(res, 404, "Không tìm thấy đơn hàng.");

    res.json({
      order: {
        id: String(order._id),
        orderCode: order.orderCode,
        fulfillmentStatus: order.fulfillmentStatus,
      },
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/cart/:cartId", requireAuth, async (req, res, next) => {
  try {
    if (!validCartId(req.params.cartId)) return sendError(res, 400, "Mã giỏ hàng không hợp lệ.");
    const cart = await Cart.findOne({ cartId: req.params.cartId }).lean();
    res.set("Cache-Control", "no-store");
    res.json(await serializeCart(cart));
  } catch (error) {
    next(error);
  }
});

app.post("/api/cart/:cartId/items", requireAuth, async (req, res, next) => {
  try {
    const { cartId } = req.params;
    const flowerId = typeof req.body.flowerId === "string" ? req.body.flowerId.trim() : "";
    if (!validCartId(cartId)) return sendError(res, 400, "Mã giỏ hàng không hợp lệ.");
    if (!flowerId || flowerId.length > 100) return sendError(res, 400, "Mã sản phẩm không hợp lệ.");

    const flower = await Flower.findOne(flowerIdQuery(flowerId)).lean();
    if (!flower) return sendError(res, 404, "Không tìm thấy sản phẩm hoa.");

    let cart = await Cart.findOne({ cartId });
    if (!cart) {
      try {
        cart = await Cart.create({ cartId, items: [] });
      } catch (error) {
        if (error.code !== 11000) throw error;
        cart = await Cart.findOne({ cartId });
        if (!cart) throw error;
      }
    }

    const item = cart.items.find((entry) => entry.flowerId === flowerId);
    if (item) {
      if (item.quantity >= 99) return sendError(res, 400, "Mỗi sản phẩm chỉ được thêm tối đa 99 cái.");
      item.quantity += 1;
    } else {
      cart.items.push({ flowerId, quantity: 1 });
    }
    await cart.save();
    res.status(201).json(await serializeCart(cart));
  } catch (error) {
    next(error);
  }
});

app.put("/api/cart/:cartId/items/:flowerId", requireAuth, async (req, res, next) => {
  try {
    const { cartId, flowerId } = req.params;
    const { quantity } = req.body;
    if (!validCartId(cartId)) return sendError(res, 400, "Mã giỏ hàng không hợp lệ.");
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
      return sendError(res, 400, "Số lượng phải là số nguyên từ 0 đến 99.");
    }

    const cart = await Cart.findOne({ cartId });
    if (!cart) return sendError(res, 404, "Không tìm thấy giỏ hàng.");
    const item = cart.items.find((entry) => entry.flowerId === flowerId);
    if (!item) return sendError(res, 404, "Không tìm thấy sản phẩm trong giỏ hàng.");

    if (quantity === 0) {
      cart.items.pull({ flowerId });
    } else {
      item.quantity = quantity;
    }
    await cart.save();
    res.json(await serializeCart(cart));
  } catch (error) {
    next(error);
  }
});

app.post("/api/cart/:cartId/checkout", requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const { cartId } = req.params;
    if (!validCartId(cartId)) return sendError(res, 400, "Mã giỏ hàng không hợp lệ.");

    const delivery = req.body?.delivery;
    const customerName = typeof delivery?.name === "string" ? delivery.name.trim() : "";
    const customerPhone = typeof delivery?.phone === "string" ? delivery.phone.trim() : "";
    const shippingAddress = typeof delivery?.address === "string" ? delivery.address.trim() : "";
    const phoneDigits = customerPhone.replace(/\D/g, "");
    if (
      !customerName ||
      customerName.length > 80 ||
      phoneDigits.length < 7 ||
      phoneDigits.length > 15 ||
      !/^[+0-9()\-\s]+$/.test(customerPhone) ||
      !shippingAddress ||
      shippingAddress.length > 240
    ) {
      return sendError(res, 400, "Vui lòng nhập tên, số điện thoại và địa chỉ giao hàng hợp lệ.");
    }

    const cart = await Cart.findOne({ cartId });
    if (!cart || cart.items.length === 0) {
      return sendError(res, 400, "Giỏ hàng đang trống.");
    }

    const cartData = await serializeCart(cart);
    if (cartData.items.length !== cart.items.length) {
      return sendError(res, 409, "Một số sản phẩm không còn tồn tại. Vui lòng kiểm tra lại giỏ hàng.");
    }

    const prices = cartData.items.map((item) => getFlowerFinalPrice(item.flower));
    if (prices.some((price) => !Number.isSafeInteger(price) || price <= 0)) {
      return sendError(res, 409, "Sản phẩm trong giỏ có giá không hợp lệ. Vui lòng kiểm tra lại.");
    }

    const orderItems = cartData.items.map(({ flowerId, quantity, flower }, index) => {
      const image = flower.imageUrl ?? flower.imageURL ?? flower.image;
      const imageUrl = typeof image === "string" ? image : image?.url ?? image?.uri ?? "";
      return {
        flowerId,
        name: String(flower.name ?? flower.title ?? ""),
        category: String(flower.category ?? flower.categoryLabel ?? ""),
        note: String(flower.note ?? flower.description ?? ""),
        imageUrl: typeof imageUrl === "string" ? imageUrl : "",
        price: prices[index],
        originalPrice: Number(flower.price),
        discountPercent: Number(flower.discountPercent) || 0,
        quantity,
        lineTotal: prices[index] * quantity,
      };
    });
    const totalVnd = orderItems.reduce((total, item) => total + item.lineTotal, 0);
    const subtotalVnd = orderItems.reduce(
      (total, item) => total + item.originalPrice * item.quantity,
      0,
    );
    const discountVnd = subtotalVnd - totalVnd;
    if (!Number.isSafeInteger(totalVnd)) {
      return sendError(res, 400, "Tổng tiền vượt quá giới hạn hợp lệ.");
    }

    const order = await FlowerOrder.create({
      orderCode: `MG-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      cartId,
      customerId: req.user._id,
      customerName,
      customerEmail: req.user.email,
      customerPhone,
      shippingAddress,
      items: orderItems,
      subtotalVnd,
      discountVnd,
      totalVnd,
      status: "demo_paid",
      fulfillmentStatus: "processing",
      paymentMethod: "demo",
    });

    cart.items = [];
    await cart.save();
    res.status(201).json({
      order: order.toObject(),
      cart: await serializeCart(cart),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/flights", (req, res) => {
  let flights = DEMO_FLIGHTS;
  const from = String(req.query.fromCode || req.query.from || "").toUpperCase();
  const to = String(req.query.toCode || req.query.to || "").toUpperCase();
  if (from) flights = flights.filter((flight) => flight.fromCode === from);
  if (to) flights = flights.filter((flight) => flight.toCode === to);
  if (from && to && flights.length === 0) flights = makeSampleFlights(from, to);

  const sort = String(req.query.sort || "recommended");
  if (sort === "price_asc") flights = [...flights].sort((a, b) => a.priceVnd - b.priceVnd);
  if (sort === "departure_asc") flights = [...flights].sort((a, b) => a.departure.localeCompare(b.departure));
  res.json({ flights, demo: true });
});

app.post("/api/bookings", requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const flight = DEMO_FLIGHTS.find((item) => item.id === req.body.flightId) || sampleFlightForId(req.body.flightId);
    const returnFlightId = typeof req.body.returnFlightId === "string" ? req.body.returnFlightId : "";
    const returnFlight = returnFlightId ? DEMO_FLIGHTS.find((item) => item.id === returnFlightId) || sampleFlightForId(returnFlightId) : null;
    const passengerCount = Number(req.body.passengerCount);
    const passengerNames = Array.isArray(req.body.passengerNames) ? req.body.passengerNames.map((name) => typeof name === "string" ? name.trim() : "") : [];
    const passengerEmail = typeof req.body.passengerEmail === "string" ? req.body.passengerEmail.trim().toLowerCase() : "";
    const passengerPhone = typeof req.body.passengerPhone === "string" ? req.body.passengerPhone.trim() : "";
    const travelDate = req.body.travelDate;
    const returnDate = req.body.returnDate || "";

    if (!flight) return sendError(res, 400, "Không tìm thấy chuyến bay mẫu.");
    if (returnFlightId && (!returnFlight || returnFlight.fromCode !== flight.toCode || returnFlight.toCode !== flight.fromCode)) {
      return sendError(res, 400, "Chuyến bay về không khớp với hành trình.");
    }
    if (!Number.isInteger(passengerCount) || passengerCount < 1 || passengerCount > 9 || passengerNames.length !== passengerCount || passengerNames.some((name) => name.length < 2 || name.length > 100)) {
      return sendError(res, 400, "Kiểm tra lại tên và số lượng hành khách.");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(passengerEmail) || passengerPhone.length < 7 || passengerPhone.length > 30) {
      return sendError(res, 400, "Email hoặc số điện thoại liên hệ chưa hợp lệ.");
    }
    if (!validDate(travelDate) || (returnFlight && (!validDate(returnDate) || returnDate < travelDate))) {
      return sendError(res, 400, "Ngày bay không hợp lệ.");
    }
    if (!["Phổ thông", "Thương gia"].includes(req.body.cabin) || !["card", "transfer"].includes(req.body.paymentMethod)) {
      return sendError(res, 400, "Hạng vé hoặc phương thức thanh toán không hợp lệ.");
    }

    const cabinFactor = req.body.cabin === "Thương gia" ? 1.8 : 1;
    const baseFare = (flight.priceVnd + (returnFlight ? returnFlight.priceVnd : 0)) * passengerCount * cabinFactor;
    const totalVnd = Math.round(baseFare) + passengerCount * 25000;
    const bookingCode = "MT" + crypto.randomBytes(4).toString("hex").toUpperCase();
    const booking = await TicketBooking.create({
      customerId: req.user._id,
      bookingCode,
      flight,
      returnFlight,
      travelDate,
      returnDate: returnFlight ? returnDate : "",
      passengerCount,
      passengerNames,
      cabin: req.body.cabin,
      passengerEmail,
      passengerPhone,
      paymentMethod: req.body.paymentMethod,
      totalVnd,
      status: "demo_only",
    });
    res.status(201).json({ booking, demo: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/bookings", requireAuth, requireCustomer, async (req, res, next) => {
  try {
    const bookings = await TicketBooking.find({ customerId: req.user._id }).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ bookings, demo: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/bookings/:bookingId", requireAuth, requireCustomer, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.bookingId)) return sendError(res, 400, "Mã đặt chỗ không hợp lệ.");
    const booking = await TicketBooking.findOne({ _id: req.params.bookingId, customerId: req.user._id }).lean();
    if (!booking) return sendError(res, 404, "Không tìm thấy đặt chỗ trong tài khoản.");
    res.json({ booking, demo: true });
  } catch (error) {
    next(error);
  }
});

app.use((req, res) => sendError(res, 404, "Không tìm thấy API: " + req.method + " " + req.path));

app.use((error, _req, res, _next) => {
  console.error(error);
  if (res.headersSent) return res.end();
  res.status(500).json({ error: "Máy chủ gặp lỗi. Vui lòng thử lại." });
});

async function start() {
  if (!MONGODB_URI) throw new Error("Thiếu MONGODB_URI. Hãy cấu hình BACKEND/.env để kết nối MongoDB.");
  await mongoose.connect(MONGODB_URI, {
    dbName: MONGODB_DB_NAME,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 8000,
  });
  app.listen(PORT, "0.0.0.0", () => {
    console.log("Mây Travel API đang chạy tại http://localhost:" + PORT);
  });
}

start().catch((error) => {
  console.error("Không thể khởi động máy chủ:", error.message);
  process.exit(1);
});
