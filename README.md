<a name="readme-top"></a>

<p align="center">
  <a href="https://anythingllm.com"><img src="https://github.com/Mintplex-Labs/anything-llm/blob/master/images/wordmark.png?raw=true" alt="AnythingLLM logo"></a>
</p>


## Project Structure

```
├── public/
│   ├── images/
│   │   ├── anythingllm-setup/
│   │   ├── cloud/
│   │   ├── faq/
│   │   ├── features/
│   │   ├── getting-started/
│   │   ├── guides/
│   │   ├── home/
│   │   ├── legal/
│   │   ├── product/
│   │   └── thumbnails/
│   ├── favicon.png
│   ├── licence.txt
│   └── robots.txt
├── pages/
│   ├── agent/
│   ├── api/
│   ├── changelog/
│   ├── cloud/
│   ├── features/
│   ├── installation/
│   ├── setup/
│   ├── _meta.json
│   └── index.mdx
├── components/
│   └── icons/
├── scripts/
│   ├── compress-images.mjs
│   └── generate-llms.mjs
├── next-env.d.ts
├── next.config.js
├── package.json
├── pull-request-template.md
├── README.md
├── theme.config.tsx
└── tsconfig.json
```

## Setup for Local Development

1. Clone this Repository to your local machine using git clone:

```sh
git clone https://github.com/Mintplex-Labs/anythingllm-docs.git
```


2. Install dependencies using yarn:

```sh
yarn
```

3. Start the development server:

```sh
yarn dev
```

## `llms.txt` and `llms-full.txt`

`yarn build` runs `scripts/generate-llms.mjs` before `next build` to automatically generate `public/llms.txt` (structured index) and `public/llms-full.txt` (full Markdown documentation) from the MDX files in `pages/`.

To regenerate both files locally without running a full Next.js build:

```sh
yarn llms
```

Both generated files are listed in `.gitignore` and kept up to date automatically on every build.

## Contributing

- Create issue
- Create PR with branch name format of `<issue number>-<short name>`
- yee haw let's merge

## License

This project is licensed under the MIT License.

_special thanks to [@ShadowArcanist](https://github.com/ShadowArcanist) for the migration to NextJS_
