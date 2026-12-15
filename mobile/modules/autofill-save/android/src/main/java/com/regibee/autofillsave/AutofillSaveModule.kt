package com.regibee.autofillsave

import android.os.Build
import android.view.autofill.AutofillManager
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Tells Android that a sign-in form was accepted. Android's password manager
 * then offers to save what was typed. See index.ts for why the app has to say so.
 */
class AutofillSaveModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AutofillSave")

    AsyncFunction("commit") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        // The session belongs to the activity, so the manager has to be the activity's own.
        appContext.currentActivity?.getSystemService(AutofillManager::class.java)?.commit()
      }
    }.runOnQueue(Queues.MAIN)
  }
}
