package com.rex.rupak.bridge

import android.accessibilityservice.AccessibilityService
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * AccessibilityService providing real screen inspection and confirmed UI automation.
 */
class RupakAccessibilityService : AccessibilityService() {

    companion object {
        @Volatile
        var instance: RupakAccessibilityService? = null
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Active screen events tracked passively for on-demand inspection
    }

    override fun onInterrupt() {}

    override fun onDestroy() {
        instance = null
        super.onDestroy()
    }

    fun tapByText(targetText: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val matches = root.findAccessibilityNodeInfosByText(targetText)
        for (node in matches) {
            var current: AccessibilityNodeInfo? = node
            while (current != null) {
                if (current.isClickable) {
                    return current.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }
                current = current.parent
            }
        }
        return false
    }

    fun typeIntoFocusedField(text: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val focused = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return false
        val args = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
        }
        return focused.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
    }

    fun summarizeVisibleScreen(): String {
        val root = rootInActiveWindow ?: return "সক্রিয় স্ক্রিন পাওয়া যায়নি।"
        val collected = mutableListOf<String>()
        fun walk(node: AccessibilityNodeInfo?) {
            if (node == null || collected.size >= 40) return
            node.text?.toString()?.trim()?.takeIf { it.isNotEmpty() }?.let { collected.add(it) }
            for (i in 0 until node.childCount) {
                walk(node.getChild(i))
            }
        }
        walk(root)
        return collected.distinct().joinToString(" | ")
    }
}
