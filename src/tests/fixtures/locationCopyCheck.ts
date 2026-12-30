// SVELTE
import { mount } from 'svelte'
// FIXTURE
import Fixture from './components/LocationCopyFixture.svelte'
import '#lib/styles/app.css'

const target = document.getElementById('app')
if (!target) throw new Error('Missing fixture mount')
mount(Fixture, {
  target,
  props: { initial: { en: 'La Galerie Paris 1839', fr: 'Galerie existante' } },
})
