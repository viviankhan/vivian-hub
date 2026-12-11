// src/components/ScreenGuard.jsx
// Wraps one screen. If that screen breaks while drawing, only it is replaced by
// a short note and a Try again button; the tabs and every other screen keep
// working. The error is saved for the health watch (lib/crashLog.js).
import React from 'react'
import { recordCrash } from '../lib/crashLog.js'

export default class ScreenGuard extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch(error) {
    // eslint-disable-next-line no-console
    console.error(`[Bloom] ${this.props.name} screen crashed:`, error)
    recordCrash(this.props.name, error)
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="screen-guard" role="alert">
        <div className="screen-guard-title">This screen stopped working.</div>
        <div className="screen-guard-sub">The other tabs still work.</div>
        <button className="screen-guard-btn" onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    )
  }
}
