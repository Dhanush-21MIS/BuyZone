import { PrismaClient, Role, LogSeverity, LogCategory, OrderStatus, PaymentStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
const prisma = new PrismaClient();
const SAMPLE_PRODUCTS = [
    {
        slug: "pulse-anc-wireless-headphones",
        title: "Pulse Wireless Bass Headphones",
        description: "Lightweight on-ear wireless headphones with deep bass, built-in mic, foldable headband, and 18-hour battery life.",
        category: "Electronics",
        pricePaise: 48900,
        mrpPaise: 89900,
        stock: 32,
        imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
        rating: 4.7,
        badge: "Bestseller",
    },
    {
        slug: "nova-smartwatch-series-x",
        title: "Nova Fitness Smart Band",
        description: "Compact digital fitness tracker with step counter, heart-rate alerts, sleep tracking, and 7-day battery backup.",
        category: "Electronics",
        pricePaise: 44900,
        mrpPaise: 79900,
        stock: 18,
        imageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80",
        rating: 4.6,
        badge: "44% Off",
    },
    {
        slug: "arc-mechanical-keyboard-75",
        title: "Arc Compact USB Keyboard",
        description: "Slim ergonomic desktop keyboard with quiet tactile keys, spill-resistant design, and plug-and-play USB cable.",
        category: "Electronics",
        pricePaise: 47900,
        mrpPaise: 74900,
        stock: 14,
        imageUrl: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80",
        rating: 4.8,
        badge: "Hot Pick",
    },
    {
        slug: "urban-glide-sneakers",
        title: "Urban Glide Running Socks (Pack of 3)",
        description: "Breathable cushioned ankle sports socks with arch support and anti-odor weave designed for all-day city comfort.",
        category: "Fashion",
        pricePaise: 24900,
        mrpPaise: 49900,
        stock: 40,
        imageUrl: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80",
        rating: 4.5,
        badge: "Trending",
    },
    {
        slug: "classic-aviator-sunglasses",
        title: "Classic Polarized Aviators",
        description: "UV400 polarized lenses in lightweight metal frames with adjustable nose pads and a protective pouch.",
        category: "Fashion",
        pricePaise: 29900,
        mrpPaise: 59900,
        stock: 55,
        imageUrl: "https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=900&q=80",
        rating: 4.4,
        badge: null,
    },
    {
        slug: "minimal-canvas-backpack",
        title: "Nomad Compact Sling Bag",
        description: "Water-resistant everyday crossbody bag with zipper pockets for phone, wallet, keys, and charger.",
        category: "Accessories",
        pricePaise: 39900,
        mrpPaise: 69900,
        stock: 27,
        imageUrl: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80",
        rating: 4.6,
        badge: "Popular",
    },
    {
        slug: "ceramic-pour-over-set",
        title: "Artisan Ceramic Coffee Mug",
        description: "Handcrafted matte-glazed stoneware mug (320ml) with ergonomic handle. Dishwasher and microwave safe.",
        category: "Home",
        pricePaise: 19900,
        mrpPaise: 34900,
        stock: 60,
        imageUrl: "https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=900&q=80",
        rating: 4.7,
        badge: null,
    },
    {
        slug: "warm-glow-desk-lamp",
        title: "Halo Mini LED Desk Lamp",
        description: "Flexible USB rechargeable study lamp with 3 brightness modes and soft eye-care warm white glow.",
        category: "Home",
        pricePaise: 34900,
        mrpPaise: 59900,
        stock: 22,
        imageUrl: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80",
        rating: 4.5,
        badge: "New",
    },
    {
        slug: "insulated-steel-bottle",
        title: "Apex Steel Water Bottle 500ml",
        description: "Double-wall stainless steel flask keeps drinks icy cold for 18 hours or warm for 10 hours.",
        category: "Accessories",
        pricePaise: 27900,
        mrpPaise: 49900,
        stock: 80,
        imageUrl: "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=80",
        rating: 4.8,
        badge: "Value Pick",
    },
    {
        slug: "studio-bluetooth-speaker",
        title: "Echo Pocket Bluetooth Speaker",
        description: "Ultra-portable wireless speaker with crisp sound, built-in strap, and 6-hour continuous playtime.",
        category: "Electronics",
        pricePaise: 42900,
        mrpPaise: 79900,
        stock: 30,
        imageUrl: "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=80",
        rating: 4.4,
        badge: null,
    },
    {
        slug: "leather-bifold-wallet",
        title: "Heritage Slim Card Wallet",
        description: "Minimalist faux-leather bifold wallet with RFID lining, 6 card slots, and slim cash sleeve.",
        category: "Accessories",
        pricePaise: 14900,
        mrpPaise: 29900,
        stock: 45,
        imageUrl: "https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=900&q=80",
        rating: 4.6,
        badge: "Protected",
    },
    {
        slug: "cotton-crew-hoodie",
        title: "Cloud Cotton Crew T-Shirt",
        description: "Soft breathable 100% cotton everyday t-shirt with relaxed regular fit and pre-shrunk finish.",
        category: "Fashion",
        pricePaise: 32900,
        mrpPaise: 59900,
        stock: 35,
        imageUrl: "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=80",
        rating: 4.7,
        badge: "New",
    },
];
async function main() {
    console.log("Seeding BuyZone database...");
    const adminPasswordHash = await bcrypt.hash("Admin@1234", 12);
    const demoPasswordHash = await bcrypt.hash("Demo@1234", 12);
    const admin = await prisma.user.upsert({
        where: { email: "admin@mykart.dev" },
        update: {},
        create: {
            name: "BuyZone Admin",
            email: "admin@mykart.dev",
            passwordHash: adminPasswordHash,
            role: Role.ADMIN,
        },
    });
    const demoUser = await prisma.user.upsert({
        where: { email: "demo@mykart.dev" },
        update: {},
        create: {
            name: "Demo Shopper",
            email: "demo@mykart.dev",
            passwordHash: demoPasswordHash,
            role: Role.CUSTOMER,
        },
    });
    const seededProducts = [];
    for (const product of SAMPLE_PRODUCTS) {
        const record = await prisma.product.upsert({
            where: { slug: product.slug },
            update: product,
            create: product,
        });
        seededProducts.push(record);
    }
    const existingOrders = await prisma.order.count();
    if (existingOrders === 0 && seededProducts.length > 0) {
        const sampleProduct = seededProducts[0];
        const subtotalPaise = sampleProduct.pricePaise;
        const taxPaise = Math.round(subtotalPaise * 0.18);
        const shippingPaise = 0;
        const totalPaise = subtotalPaise + taxPaise + shippingPaise;
        const stuckOrder = await prisma.order.create({
            data: {
                orderNumber: "BZ-SEED-1001",
                userId: demoUser.id,
                status: OrderStatus.PENDING_PAYMENT,
                subtotalPaise,
                taxPaise,
                shippingPaise,
                totalPaise,
                idempotencyKey: "seed-idem-1001",
                shippingName: "Demo Shopper",
                shippingPhone: "9876543210",
                shippingAddress: "42 MG Road, Indiranagar",
                shippingCity: "Bengaluru",
                shippingPincode: "560038",
                items: {
                    create: {
                        productId: sampleProduct.id,
                        titleSnapshot: sampleProduct.title,
                        pricePaiseSnapshot: sampleProduct.pricePaise,
                        quantity: 1,
                    },
                },
            },
        });
        const stuckPayment = await prisma.payment.create({
            data: {
                orderId: stuckOrder.id,
                gateway: "SIMULATOR",
                gatewayOrderId: "order_sim_seed_1001",
                gatewayPaymentId: "pay_sim_seed_1001",
                status: PaymentStatus.AMOUNT_DEDUCTED_UNCONFIRMED,
                amountPaise: totalPaise,
                currency: "INR",
                method: "UPI",
                amountDeducted: true,
                errorCode: "CALLBACK_TIMEOUT",
                errorDescription: "Customer UPI account debited, but browser closed before callback verification.",
                signatureVerified: false,
                webhookVerified: false,
                metadata: {
                    simulated: true,
                    bankRef: "UTR202612250098123",
                },
            },
        });
        await prisma.reconciliationEvent.create({
            data: {
                orderId: stuckOrder.id,
                paymentId: stuckPayment.id,
                scenario: "AMOUNT_DEDUCTED_CALLBACK_FAILED",
                previousStatus: "PENDING",
                newStatus: "AMOUNT_DEDUCTED_UNCONFIRMED",
                actionTaken: "FLAGGED_FOR_RECONCILIATION",
                resolved: false,
                note: "Sample stuck transaction seeded for Admin Monitor testing.",
            },
        });
        await prisma.systemLog.createMany({
            data: [
                {
                    requestId: "req_seed_001",
                    severity: LogSeverity.INFO,
                    category: LogCategory.SYSTEM,
                    message: "BuyZone sample catalog (all under ₹500) seeded successfully",
                    userId: admin.id,
                    userEmail: admin.email,
                    path: "/prisma/seed",
                    method: "SEED",
                },
                {
                    requestId: "req_seed_002",
                    severity: LogSeverity.CRITICAL,
                    category: LogCategory.RECONCILIATION,
                    message: "Amount deducted from customer UPI but checkout callback was not received",
                    userId: demoUser.id,
                    userEmail: demoUser.email,
                    orderId: stuckOrder.id,
                    paymentId: stuckPayment.id,
                    errorCode: "CALLBACK_TIMEOUT",
                    path: "/api/payments/verify",
                    method: "POST",
                    statusCode: 408,
                    metadata: {
                        bankRef: "UTR202612250098123",
                        amountPaise: totalPaise,
                    },
                },
            ],
        });
    }
    console.log(`Seeded ${seededProducts.length} BuyZone products (all under ₹500).`);
    console.log("Admin Login:    admin@mykart.dev / Admin@1234");
    console.log("Customer Login: demo@mykart.dev / Demo@1234");
}
main()
    .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
