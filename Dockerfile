FROM nginx:1.28-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html styles.css main.js pen.js /usr/share/nginx/html/
COPY data /usr/share/nginx/html/data
COPY downloads /usr/share/nginx/html/downloads
COPY fonts /usr/share/nginx/html/fonts
COPY grid /usr/share/nginx/html/grid
COPY images /usr/share/nginx/html/images
COPY vendor /usr/share/nginx/html/vendor
