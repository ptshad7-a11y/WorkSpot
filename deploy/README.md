# Deploy WorkSpot to one Ubuntu EC2 instance

This repository is prepared to run the React/Vite frontend and Node backend on one Ubuntu EC2 instance. The backend serves the production frontend build and API together on port 3000. Nginx provides the public HTTP/HTTPS endpoint.

## Before you begin

- Create an Ubuntu 24.04 LTS EC2 instance and check AWS pricing before launching.
- Security group inbound rules: SSH (22) from your IP only; HTTP (80) and HTTPS (443) from anywhere. Do not expose port 3000.
- Create a DNS A record pointing your domain to the instance's public IP. HTTPS setup below requires a domain.
- Keep the downloaded EC2 private key (`.pem`) safe and private.

## 1. Connect and install packages

From Windows PowerShell, use the key file and public DNS name shown in the EC2 console:

```powershell
ssh -i "$env:USERPROFILE\Downloads\workspot-key.pem" ubuntu@YOUR_EC2_PUBLIC_DNS
```

On the EC2 terminal:

```bash
sudo apt update
sudo apt install -y curl git nginx
curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh
sudo -E bash nodesource_setup.sh
sudo apt install -y nodejs
node --version
```

## 2. Clone and build the frontend

```bash
sudo mkdir -p /opt/workspot
sudo chown ubuntu:ubuntu /opt/workspot
git clone https://github.com/ptshad7-a11y/WorkSpot.git /opt/workspot/app
cd /opt/workspot/app/Frontend
nano .env
```

Set the Google OAuth client ID in `Frontend/.env`:

```text
VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
```

Save the file, then build:

```bash
npm ci
npm run build
```

## 3. Configure backend secrets

```bash
cd /opt/workspot/app/Backend
nano .env
```

Set values for the following variables. Use the same Google OAuth client ID as the frontend. Set a unique, strong admin password. Keep this file private and never commit it.

```text
PORT=3000
NODE_ENV=production
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
RESEND_API_KEY=your-resend-api-key
OTP_FROM_EMAIL=WorkSpot <verify@yourdomain.com>
ADMIN_EMAIL=you@example.com
ADMIN_PASSWORD=replace-with-a-long-unique-password
```

Install backend dependencies:

```bash
npm ci
```

## 4. Start WorkSpot automatically

Copy the included service file and enable it:

```bash
sudo cp /opt/workspot/app/deploy/workspot.service /etc/systemd/system/workspot.service
sudo systemctl daemon-reload
sudo systemctl enable --now workspot
sudo systemctl status workspot --no-pager
```

## 5. Set up Nginx and HTTPS

Replace `YOUR_DOMAIN` with your domain, then install the Nginx config:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo sed 's/YOUR_DOMAIN/yourdomain.com/g' /opt/workspot/app/deploy/nginx-workspot.conf | sudo tee /etc/nginx/sites-available/workspot >/dev/null
sudo ln -s /etc/nginx/sites-available/workspot /etc/nginx/sites-enabled/workspot
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d yourdomain.com
```

Replace `yourdomain.com` with the same real domain. In Google Cloud OAuth settings, add `https://yourdomain.com` as an authorized JavaScript origin. Then visit `https://yourdomain.com`.

## Updating the site

```bash
cd /opt/workspot/app
git pull origin main
cd Frontend
npm ci
npm run build
cd ../Backend
npm ci
sudo systemctl restart workspot
```

## Data and backups

The app stores accounts, bookings, products, and categories in `Backend/data.json`; uploaded product images are under `Backend/uploads/`. The local data file is excluded from Git, so a new EC2 deployment starts with a fresh database and creates the admin account from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Back up the EC2 data files and disk. This file-based storage is intended for a single-instance demo, not a multi-server production deployment.
