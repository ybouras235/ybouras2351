# CLAUDE.md

This file provides guidance for AI assistants working in this repository.

## Repository Overview

This is a minimal GitHub repository (`ybouras2351`) that serves as a template/starter for deploying containerized applications to **Google Kubernetes Engine (GKE)** using GitHub Actions CI/CD.

**Current state:** The repository contains only a CI/CD workflow definition and a license — no application source code exists yet.

## Repository Structure

```
.
├── .github/
│   └── workflows/
│       └── google.yml       # GKE build & deploy workflow
├── LICENSE                  # Repository license
└── README.md                # Minimal readme (title only)
```

## CI/CD Workflow: `.github/workflows/google.yml`

The single workflow file defines a **"Build and Deploy to GKE"** pipeline triggered on push to the `"main"` branch.

### Pipeline Steps

1. **Checkout** — checks out repository code
2. **Authenticate to Google Cloud** — uses Workload Identity Federation (preferred over service account keys)
3. **Docker Auth** — authenticates Docker to Google Artifact Registry using the OAuth2 token
4. **Set up GKE credentials** — fetches kubeconfig for the target cluster
5. **Build and push Docker container** — builds image tagged with `GITHUB_SHA` and pushes to Artifact Registry
6. **Set up Kustomize** — downloads kustomize v5.4.3 for Kubernetes manifest management
7. **Deploy to GKE** — updates image tag via kustomize, applies manifests, and waits for rollout

### Environment Variables (all require TODO configuration)

| Variable | Description | Default |
|---|---|---|
| `PROJECT_ID` | Google Cloud project ID | `my-project` |
| `GAR_LOCATION` | Artifact Registry region | `us-central1` |
| `GKE_CLUSTER` | GKE cluster name | `cluster-1` |
| `GKE_ZONE` | GKE cluster zone | `us-central1-c` |
| `DEPLOYMENT_NAME` | Kubernetes deployment name | `gke-test` |
| `REPOSITORY` | Artifact Registry repository name | `samples` |
| `IMAGE` | Docker image name | `static-site` |
| `WORKLOAD_IDENTITY_PROVIDER` | Full WIF provider resource name | placeholder |

### Required GitHub Secrets / Permissions

- No explicit GitHub Secrets needed — authentication uses **Workload Identity Federation** via `id-token: write` permission
- The workflow runs in the `production` environment

## Missing Files (needed for the workflow to function)

Before the workflow can run successfully, the following must be added:

- **`Dockerfile`** — required for the `docker build` step
- **`deployment.yml`** or **`kustomization.yml`** — required for `kustomize build` and `kubectl apply`
- **`service.yml`** — typically needed for Kubernetes service definitions

## Development Conventions

### Branch Strategy

- Production deployments trigger from the `main` branch (note: the workflow has a quoting issue — the trigger is `'"main"'` with literal quotes, which will **not** match actual pushes to `main`; this should be corrected to `"main"` or `main`)
- Feature branches should follow standard Git flow

### Google Cloud Setup Requirements

Before this workflow is functional:

1. Enable APIs: Artifact Registry, GKE, IAM Credentials API
2. Create a Workload Identity Pool and Provider linked to the GitHub repository
3. Grant the WIF service account:
   - `roles/artifactregistry.admin`
   - `roles/container.developer`
4. Update all `TODO` values in the `env` block of `google.yml`

### Kubernetes Manifests

The workflow assumes Kustomize-based manifest management. Any Kubernetes manifests added should be compatible with `kustomize build .` in the repository root.

### Docker Image Tagging

Images are tagged using `GITHUB_SHA` for immutable, traceable deployments:
```
{GAR_LOCATION}-docker.pkg.dev/{PROJECT_ID}/{REPOSITORY}/{IMAGE}:{GITHUB_SHA}
```

## Known Issues

1. **Branch trigger quoting bug** (`.github/workflows/google.yml` line 39): The branch filter `'"main"'` includes literal quote characters — this should be `- "main"` or `- main`
2. **Kustomize download issue** (line 106): The `curl` command downloads a `.tar.gz` but treats it as a binary (`-sfLo kustomize`) — it should be piped through `tar` to extract the binary
