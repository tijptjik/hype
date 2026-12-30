// SVELTE
import { mount } from 'svelte'
// FIXTURE
import Fixture from './components/LocationRestoreFixture.svelte'
import '#lib/styles/app.css'
const target = document.getElementById('app')
if (!target) throw new Error('Missing fixture mount')
mount(Fixture, { target })
