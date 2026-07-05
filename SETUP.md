# ISMUN Delegate Allocation Portal

## Quick Start (Local Setup)

### Prerequisites
- **Node.js** 18+ installed
- **PostgreSQL** installed and running

### Step 1: Install PostgreSQL (if you don't have it)

**Mac:**
```bash
brew install postgresql@16
brew services start postgresql@16
```

**Windows:**
Download from https://www.postgresql.org/download/ and install. Remember the password you set for the `postgres` user.

**Linux (Ubuntu/Debian):**
```bash
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
```

### Step 2: Create the database

```bash
# If using default postgres user with no password:
createdb app_db

# If postgres has a password:
psql -U postgres -c "CREATE DATABASE app_db;"
```

### Step 3: Configure your `.env` file

Create a `.env` file in the project root:

```env
# If your postgres has no password:
DATABASE_URL=postgresql://postgres@127.0.0.1:5432/app_db

# If your postgres has a password (most common on Windows):
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/app_db

# If using a different host/port:
DATABASE_URL=postgresql://postgres:password@localhost:5432/app_db
```

### Step 4: Run the automated setup

```bash
chmod +x setup.sh
./setup.sh
```

**Or manually:**
```bash
npm install
npx drizzle-kit push --force
npm run build
npm run dev
```

### Step 5: Seed the database

Open http://localhost:3000 — the database will auto-seed on first visit.

Or manually:
```bash
curl -X POST http://localhost:3000/api/seed
```

### Step 6: Upload delegates

1. Login as admin (`admin` / `admin`)
2. Go to **Upload** tab
3. Upload your Excel file (.xlsx)
4. The system auto-detects columns and assigns delegates to their 1st preference

---

## Login Credentials

| Role | Username | Password |
|------|----------|----------|
| 👑 Admin | `admin` | `admin` |
| UNHRC EB | `UNHRC` | `UNHRC` |
| UNSC EB | `UNSC` | `UNSC` |
| UNGA EB | `UNGA` | `UNGA` |
| ECOSOC EB | `ECOSOC` | `ECOSOC` |
| UNODC EB | `UNODC` | `UNODC` |
| OPEC+ EB | `OPEC+` | `OPEC+` |
| CCC EB | `CCC` | `CCC` |
| JCC EB | `JCC` | `JCC` |
| AIPPM EB | `AIPPM` | `AIPPM` |
| IPL EB | `IPL` | `IPL` |

---

## Troubleshooting

### "DATABASE_URL is required"
Your `.env` file is missing or `DATABASE_URL` isn't set. See Step 3 above.

### "connect ECONNREFUSED 127.0.0.1:5432"
PostgreSQL isn't running. Start it:
- Mac: `brew services start postgresql@16`
- Windows: Start the PostgreSQL service from Services
- Linux: `sudo systemctl start postgresql`

### "password authentication failed"
Update your `.env` with the correct PostgreSQL password:
```
DATABASE_URL=postgresql://postgres:YOUR_ACTUAL_PASSWORD@127.0.0.1:5432/app_db
```

### "database app_db does not exist"
Create it first:
```bash
psql -U postgres -c "CREATE DATABASE app_db;"
```

### Committee EB sees no delegates
Make sure you've uploaded an Excel file as admin first. Each delegate gets assigned to their 1st preference committee automatically.
