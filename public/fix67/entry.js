import { mount } from './ui.js';
import { connect } from './transport.js';

mount(document.getElementById('work'), connect());
