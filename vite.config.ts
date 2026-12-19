import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function questionnaireSharePage(): Plugin {
  return {
    name: 'ferda-questionnaire-share-page',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const index = bundle['index.html']
        if (index?.type !== 'asset' || typeof index.source !== 'string') {
          this.error('Cannot build the questionnaire share page without index.html')
        }

        // Messages and other link crawlers read the HTML without running React.
        const image = 'https://ferdagolf.com/share/road-to-ferda-2027.jpg'
        const metadata = `<title>The Road to Ferda</title>
    <meta name="description" content="Share your preferences for the 2027 Ferda Invitational." />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="The Road to Ferda" />
    <meta property="og:description" content="2027 Player Questionnaire" />
    <meta property="og:url" content="https://ferdagolf.com/road-to-ferda" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="The Road to Ferda, 2027 Player Questionnaire, over a golf fairway at dusk." />`

        this.emitFile({
          type: 'asset',
          fileName: 'road-to-ferda.html',
          source: index.source.replace(/<!-- start link preview -->[\s\S]*?<!-- end link preview -->/, metadata),
        })
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), questionnaireSharePage()],
  base: '/',
})
