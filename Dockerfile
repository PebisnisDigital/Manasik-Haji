FROM node:22-alpine
WORKDIR /app
COPY public/landing-v2.html ./public/landing-v2.html
COPY public/lp2-media/ ./public/lp2-media/
COPY tools/lp2-staging-server.mjs ./tools/lp2-staging-server.mjs
COPY tools/lp2-staging-checkout.js ./tools/lp2-staging-checkout.js
ENV NODE_ENV=production
USER node
CMD ["node","tools/lp2-staging-server.mjs"]
