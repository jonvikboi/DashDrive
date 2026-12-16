import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: ['index.html', 'figures/index.html'],
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'model-tools',
              test: /node_modules[\\/]three[\\/]examples[\\/]jsm[\\/](loaders|utils|geometries)[\\/]/,
              priority: 1,
            },
            { name: 'renderer', test: /node_modules[\\/]three[\\/]build[\\/]/, priority: 2 },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 650,
  },
})
