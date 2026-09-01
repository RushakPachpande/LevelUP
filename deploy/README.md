# LevelUP Production Deployment Guide

This document describes the complete production deployment process for LevelUP.

Target environment:

- Ubuntu 22.04 LTS
- Nginx latest stable
- Node.js LTS
- PM2 process manager
- Let's Encrypt SSL
- HTTPS
- HTTP/2 enabled

The purpose of this document is to make future VPS deployments repeatable.

---

# Production Architecture

```
Internet
   |
   |
HTTPS + HTTP/2
   |
   |
Nginx
   |
   +-----------------------------+
   |                             |
   |                             |
Frontend                         API
Static SPA                       Node.js

levelup.fureinc.com              api.levelup.fureinc.com
admin.levelup.fureinc.com                localhost:3000

   |
   |
/var/www/html/LevelUP/*/dist
```

---



# 1. Server Preparation



## Check Ubuntu version

```bash
lsb_release -a
```

Expected:

```
Ubuntu 22.04 LTS
```

---



## Update system

```bash
sudo apt update
sudo apt upgrade -y
```

---



# 2. Install Required Packages

```bash
sudo apt install -y \
curl \
git \
ca-certificates \
gnupg2 \
certbot \
python3-certbot-nginx
```

---



# 3. Install Latest Stable Nginx

Ubuntu repositories may contain older versions.

Use official Nginx repository.

---



## Backup existing configuration

```bash
sudo cp -a /etc/nginx /etc/nginx.backup.$(date +%F)
```

---



## Add Nginx signing key

```bash
curl https://nginx.org/keys/nginx_signing.key | \
gpg --dearmor | \
sudo tee /usr/share/keyrings/nginx-archive-keyring.gpg >/dev/null
```

Verify:

```bash
gpg --dry-run --quiet --import --import-options import-show \
/usr/share/keyrings/nginx-archive-keyring.gpg
```

---



## Add repository

```bash
echo "deb [signed-by=/usr/share/keyrings/nginx-archive-keyring.gpg] \
http://nginx.org/packages/ubuntu \
$(lsb_release -cs) nginx" | \
sudo tee /etc/apt/sources.list.d/nginx.list
```

---



## Pin repository

```bash
echo -e "Package: *\nPin: origin nginx.org\nPin-Priority: 900" | \
sudo tee /etc/apt/preferences.d/99nginx
```

---



## Install Nginx

```bash
sudo apt update
sudo apt install nginx
```

Verify:

```bash
nginx -v
```

Expected:

```
nginx version: nginx/1.30.x
```

---



# 4. Verify HTTP/2 Support

Check:

```bash
nginx -V 2>&1 | grep http_v2
```

Expected:

```
--with-http_v2_module
```

Optional HTTP/3 check:

```bash
nginx -V 2>&1 | grep http_v3
```

---



# 5. Nginx Configuration Location

This server uses the official Nginx package.

Configuration directory:

```
/etc/nginx/conf.d/
```

Do not use:

```
/etc/nginx/sites-enabled/
```

unless intentionally using Ubuntu's default Nginx package.

---



# 6. API Deployment Configuration

Template location:

```
deploy/nginx/api.levelup.conf.example
```

Copy:

```bash
sudo cp /var/www/html/LevelUP/deploy/nginx/api.levelup.conf.example \
/etc/nginx/conf.d/api.levelup.conf
```

Expected flow:

```
Browser
   |
HTTPS + HTTP/2
   |
Nginx
   |
HTTP/1.1 localhost
   |
Node.js API :3000
```

---



# 7. Frontend Deployment Configuration

Frontend directory structure:

```
/var/www/html/LevelUP/

├── levelup-client/
│   └── dist/

└── levelup-admin/
    └── dist/
```

Create directories:

```bash
sudo mkdir -p /var/www/html/LevelUP/levelup-client/dist
sudo mkdir -p /var/www/html/LevelUP/levelup-admin/dist
```

Copy Nginx config:

```bash
sudo cp /var/www/html/LevelUP/deploy/nginx/levelup.conf.example \
/etc/nginx/conf.d/levelup.conf
```

---



# 8. Test Nginx Configuration

Always test before reload:

```bash
sudo nginx -t
```

Expected:

```
syntax is ok
test is successful
```

Reload:

```bash
sudo systemctl reload nginx
```

---



# 9. DNS Configuration

Before SSL certificates can be created, DNS must point to this VPS.

Required domains:

```
api.levelup.fureinc.com
levelup.fureinc.com
admin.levelup.fureinc.com
```

Example:

```
api      -> VPS public IP
levelup  -> VPS public IP
admin    -> VPS public IP
```

Verify:

```bash
dig api.levelup.fureinc.com +short

dig levelup.fureinc.com +short

dig admin.levelup.fureinc.com +short
```

---



# 10. SSL Certificates

After DNS points to this VPS:

## API certificate

```bash
sudo certbot --nginx \
-d api.levelup.fureinc.com
```

---



## Frontend certificates

```bash
sudo certbot --nginx \
-d levelup.fureinc.com \
-d admin.levelup.fureinc.com
```

---

Check certificates:

```bash
sudo certbot certificates
```

Expected:

```
api.levelup.fureinc.com
levelup.fureinc.com
admin.levelup.fureinc.com
```

---



# 11. Verify HTTP/2

API:

```bash
curl -I --http2 https://api.levelup.fureinc.com
```

Frontend:

```bash
curl -I --http2 https://levelup.fureinc.com
```

Admin:

```bash
curl -I --http2 https://admin.levelup.fureinc.com
```

Expected:

```
HTTP/2 200
```

---



# 12. Install Node.js

Install NVM:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh | bash
```

Reload:

```bash
source ~/.bashrc
```

Install Node:

```bash
nvm install 24
```

Set default:

```bash
nvm alias default 24
```

Verify:

```bash
node -v
npm -v
```

---



# 13. Install PM2

```bash
npm install -g pm2
```

Verify:

```bash
pm2 -v
```

---



# 14. Start API Using PM2

Go to API:

```bash
cd api
```

Install dependencies:

```bash
npm install
```

Start:

```bash
pm2 start ecosystem.config.cjs
```

Check:

```bash
pm2 status
```

Save:

```bash
pm2 save
```

Enable startup:

```bash
pm2 startup
```

Run the command generated by PM2.

---



# 15. Deploy Frontend

Build frontend:

```bash
npm run build
```

Copy student build:

```bash
rsync -av dist/ \
/var/www/html/LevelUP/levelup-client/dist/
```

Copy admin build:

```bash
rsync -av dist/ \
/var/www/html/LevelUP/levelup-admin/dist/
```

---



# 16. Permissions

Recommended:

```bash
sudo chown -R www-data:www-data /var/www/html/LevelUP
```

---



# 17. Security Headers

Add inside HTTPS server blocks:

```nginx
add_header X-Content-Type-Options "nosniff" always;

add_header X-Frame-Options "SAMEORIGIN" always;

add_header Referrer-Policy "strict-origin-when-cross-origin" always;
```

---



# 18. SSL Renewal Test

Certbot installs automatic renewal.

Test:

```bash
sudo certbot renew --dry-run
```

---



# 19. Firewall Setup

Allow SSH:

```bash
sudo ufw allow OpenSSH
```

Allow HTTP:

```bash
sudo ufw allow 80/tcp
```

Allow HTTPS:

```bash
sudo ufw allow 443/tcp
```

Enable:

```bash
sudo ufw enable
```

Check:

```bash
sudo ufw status
```

---



# 20. Final Production Checklist

```
[ ] Ubuntu updated

[ ] Nginx latest stable installed

[ ] HTTP/2 enabled

[ ] DNS points to VPS

[ ] SSL certificates installed

[ ] HTTPS verified

[ ] Node.js installed

[ ] PM2 installed

[ ] API running

[ ] PM2 startup enabled

[ ] Frontend builds copied

[ ] Nginx tested

[ ] Certbot renewal tested

[ ] Firewall enabled
```

---



# Useful Commands



## Nginx

Status:

```bash
sudo systemctl status nginx
```

Reload:

```bash
sudo systemctl reload nginx
```

Test:

```bash
sudo nginx -t
```

View loaded configuration:

```bash
sudo nginx -T
```

---



## PM2

Status:

```bash
pm2 status
```

Logs:

```bash
pm2 logs
```

Restart:

```bash
pm2 restart all
```

---



## SSL

List:

```bash
sudo certbot certificates
```

Renew:

```bash
sudo certbot renew
```

---



# Deployment Philosophy

All production configuration should stay inside the repository.   

Recommended structure:

```
deploy/
├── nginx/
│   ├── api.levelup.conf.example
│   └── levelup.conf.example
│
├── ecosystem.config.cjs
│
└── README.md

```

Future deployment process:

1. Install dependencies
2. Copy Nginx configuration
3. Point DNS
4. Generate SSL certificates
5. Deploy API
6. Deploy frontend
7. Verify HTTPS and HTTP/2

No manual configuration should be required.