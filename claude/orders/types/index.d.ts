export type OrderState = 'open' | 'claimed' | 'done' | 'dropped'

export type Order = {
  id: number
  text: string
  at: number
  state: OrderState
  /** Claude's note when it marked it done, or why it was dropped */
  note?: string
  /** the session or worker it was handed to */
  to?: string
}

declare module 'claude-code' {
  interface PluginState {
    orders: {
      list: Shaped<Order[]>
      isNag: boolean
    }
  }
}
