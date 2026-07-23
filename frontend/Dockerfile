FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install
COPY . .

ARG API_URL=http://localhost:4000/api
RUN sed -i "s#__API_URL__#${API_URL}#g" src/environments/env.js

RUN npx ng build --configuration production

FROM nginx:alpine
COPY --from=build /app/dist/frontend /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
