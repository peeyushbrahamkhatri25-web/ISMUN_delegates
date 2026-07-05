#!/usr/bin/env bash
set -e

echo ""
echo "╔══════════════════════════════════════════════════════╗"
echo "║   ISMUN Delegate Allocation Portal — Local Setup    ║"
echo "╚══════════════════════════════════════════════════════╝"
echo ""

# Check if .env exists
if [ ! -f .env ]; then
  echo "📝 Creating .env file..."
  echo "DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db" > .env
  echo "   Created .env with default DATABASE_URL"
  echo ""
  echo "   ⚠️  If your PostgreSQL password is different, edit .env now:"
  echo "      DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/app_db"
  echo ""
fi

# Read DATABASE_URL from .env
source .env 2>/dev/null || true
DB_URL=$(grep DATABASE_URL .env | cut -d= -f2-)

if [ -z "$DB_URL" ]; then
  echo "❌ DATABASE_URL not found in .env"
  exit 1
fi

echo "📦 DATABASE_URL: $DB_URL"
echo ""

# Check if psql is available
if command -v psql &> /dev/null; then
  echo "✅ PostgreSQL client found"
  
  # Try to create the database
  echo "🗄️  Creating database 'app_db' if it doesn't exist..."
  psql "${DB_URL%/app_db}/postgres" -c "CREATE DATABASE app_db;" 2>/dev/null && echo "   Database created!" || echo "   Database already exists (or will be created by drizzle)"
else
  echo "⚠️  psql not found. Make sure PostgreSQL is installed and running."
  echo "   Install:"
  echo "     Mac:    brew install postgresql && brew services start postgresql"
  echo "     Ubuntu: sudo apt install postgresql"
  echo "     Windows: Download from https://www.postgresql.org/download/"
fi

echo ""
echo "📊 Pushing database schema..."
npx drizzle-kit push --force

echo ""
echo "🌱 Installing dependencies..."
npm install

echo ""
echo "🔨 Building the project..."
npm run build

echo ""
echo "✅ Setup complete!"
echo ""
echo "To start the app:"
echo "  npm run dev"
echo ""
echo "Then open http://localhost:3000 and click 'Seed Database' on first load"
echo ""
echo "Login credentials:"
echo "  👑 Admin:    admin / admin"
echo "  🏛️ UNHRC EB:  UNHRC / UNHRC"
echo "  🏛️ UNSC EB:   UNSC / UNSC"
echo "  🏛️ UNGA EB:   UNGA / UNGA"
echo "  🏛️ ECOSOC EB: ECOSOC / ECOSOC"
echo "  🏛️ UNODC EB:  UNODC / UNODC"
echo "  🏛️ OPEC+ EB:  OPEC+ / OPEC+"
echo "  🏛️ CCC EB:    CCC / CCC"
echo "  🏛️ JCC EB:    JCC / JCC"
echo "  🏛️ AIPPM EB:  AIPPM / AIPPM"
echo "  🏛️ IPL EB:    IPL / IPL"
echo ""
