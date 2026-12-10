# Monsoon AI

A browser dashboard for rainfall forecasts in Bengaluru, Mysuru, and Mangaluru. It uses the Open-Meteo forecast API and bundles the trained Random Forest, daily rainfall records, and the historical regime ablation report.

## Vercel

Import this Git repository as the Vercel project `monsoo`. Set the production branch to `main` and keep the repository root as the project root. The framework is **Other**, and `vercel.json` serves the static files in `public`. The project needs no build command or environment variables.

For a local preview, run `python -m http.server --directory public 3000`.
